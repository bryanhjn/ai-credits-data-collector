const crypto = require("crypto");
const tcb = require("@cloudbase/node-sdk");

const app = tcb.init();
const db = app.database();
const functionToken = process.env.CLOUD_FUNCTION_TOKEN || "";

function response(statusCode, data) {
  return {
    isBase64Encoded: false,
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(data),
  };
}

function getHeader(event, name) {
  const headers = event.headers || {};
  const expectedName = name.toLowerCase();

  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() === expectedName) {
      return value;
    }
  }

  return undefined;
}

function tokenMatches(receivedToken) {
  const expected = Buffer.from(functionToken);
  const received = Buffer.from(receivedToken || "");

  return (
    expected.length > 0 &&
    expected.length === received.length &&
    crypto.timingSafeEqual(expected, received)
  );
}

function parseRecord(event) {
  if (event.body && typeof event.body === "object") {
    return event.body;
  }

  if (typeof event.body === "string") {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;

    if (!body.trim()) {
      throw new Error("Request body is required");
    }

    return JSON.parse(body);
  }

  if (typeof event === "object") {
    return event;
  }

  throw new Error("Request body must be valid JSON");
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

exports.main = async (event) => {
  const authorization = getHeader(event, "Authorization");
  const receivedToken = authorization && authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";

  if (!tokenMatches(receivedToken)) {
    return response(401, { success: false, error: "Unauthorized" });
  }

  try {
    const record = parseRecord(event);
    validateRecord(record);
    const { _id: documentId, ...document } = record;
    await db.collection("copilot_usage").doc(documentId).set(document);
    return response(200, { success: true, id: record._id });
  } catch (error) {
    console.error("Failed to save copilot usage", error);
    return response(400, { success: false, error: error.message });
  }
};
