const fs = require("fs");
const path = require("path");

function parseDotEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const text = fs.readFileSync(filePath, "utf8");
  const env = {};

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const idx = line.indexOf("=");
    if (idx <= 0) {
      continue;
    }

    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  }

  return env;
}

function toPositiveInt(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const num = Number.parseInt(String(value), 10);
  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }

  return num;
}

function readConfig() {
  const cwd = process.cwd();
  const projectRoot = path.resolve(__dirname, "..");
  const envFromRoot = parseDotEnv(path.join(projectRoot, ".env"));
  const envFromCwd = parseDotEnv(path.join(cwd, ".env"));

  const get = (key) => {
    if (process.env[key] !== undefined) {
      return process.env[key];
    }
    if (envFromCwd[key] !== undefined) {
      return envFromCwd[key];
    }
    return envFromRoot[key];
  };

  const outputPathRaw = get("OUTPUT_PATH") || "./data/copilot-usage.jsonl";

  const config = {
    cookie: get("COOKIE") || "",
    pollIntervalMinutes: toPositiveInt(get("POLL_INTERVAL_MINUTES"), 15),
    outputPath: path.isAbsolute(outputPathRaw)
      ? outputPathRaw
      : path.resolve(projectRoot, outputPathRaw),
    requestTimeoutMs: toPositiveInt(get("REQUEST_TIMEOUT_MS"), 10000),
    retryCount: toPositiveInt(get("RETRY_COUNT"), 10),
    retryDelayMs: toPositiveInt(get("RETRY_DELAY_MS"), 1200),
    entitlementUrl:
      get("GITHUB_ENTITLEMENT_URL") ||
      "https://github.com/github-copilot/chat/entitlement",
    httpProxy: get("HTTP_PROXY") || "",
    httpsProxy: get("HTTPS_PROXY") || "",
    cloudFunctionUrl: get("CLOUD_FUNCTION_URL") || "",
    cloudFunctionToken: get("CLOUD_FUNCTION_TOKEN") || "",
    cloudFunctionTimeoutMs: toPositiveInt(
      get("CLOUD_FUNCTION_TIMEOUT_MS"),
      15000
    ),
    cloudFunctionRetryCount: toPositiveInt(
      get("CLOUD_FUNCTION_RETRY_COUNT"),
      2
    ),
    cloudFunctionRetryDelayMs: toPositiveInt(
      get("CLOUD_FUNCTION_RETRY_DELAY_MS"),
      1200
    ),
  };

  const errors = [];
  if (!config.cookie.trim()) {
    errors.push("Missing COOKIE. Create .env and set COOKIE=<your GitHub cookie header>");
  }

  if (errors.length > 0) {
    const err = new Error(errors.join("\n"));
    err.name = "ConfigError";
    throw err;
  }

  return config;
}

module.exports = {
  readConfig,
};
