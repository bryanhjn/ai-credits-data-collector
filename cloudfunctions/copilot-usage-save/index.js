const http = require("http");
const { URL } = require("url");

const functionToken = process.env.CLOUD_FUNCTION_TOKEN || "";
let collection;

function getCollection() {
  if (!collection) {
    const cloudbase = require("@cloudbase/node-sdk");
    const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV });
    collection = app.database().collection("copilot_usage");
  }

  return collection;
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 16 * 1024) {
        reject(new Error("Request body is too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("Request body must be valid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function validateRecord(record) {
  const expectedId = /^\d{4}-\d{2}-\d{2}$/;
  if (!record || typeof record !== "object" || !expectedId.test(record._id)) {
    throw new Error("_id must be a date formatted as YYYY-MM-DD");
  }

  if (
    record.date !== record._id ||
    !Number.isInteger(record.year) ||
    !Number.isInteger(record.month) ||
    !Number.isInteger(record.day) ||
    !Number.isFinite(record.usedCredits) ||
    typeof record.queriedAt !== "string"
  ) {
    throw new Error("Record fields are invalid");
  }
}

function isAuthorized(req) {
  return Boolean(functionToken) && req.headers.authorization === `Bearer ${functionToken}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const isSavePath =
    url.pathname === "/" || url.pathname === "/copilot-usage-save";

  if (req.method !== "POST" || !isSavePath) {
    sendJson(res, 404, { success: false, error: "Not found" });
    return;
  }

  if (!isAuthorized(req)) {
    sendJson(res, 401, { success: false, error: "Unauthorized" });
    return;
  }

  try {
    const record = await readJsonBody(req);
    validateRecord(record);
    await getCollection().doc(record._id).set(record);
    sendJson(res, 200, { success: true, id: record._id });
  } catch (error) {
    console.error("Failed to save copilot usage", error);
    sendJson(res, 400, { success: false, error: error.message });
  }
});

server.listen(9000);