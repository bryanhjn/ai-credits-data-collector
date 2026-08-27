const fs = require("fs");
const path = require("path");

function ensureDirForFile(filePath) {
  const dir = path.dirname(path.resolve(filePath));
  fs.mkdirSync(dir, { recursive: true });
}

function appendJsonl(filePath, record) {
  ensureDirForFile(filePath);
  const line = `${JSON.stringify(record)}\n`;
  fs.appendFileSync(filePath, line, { encoding: "utf8" });
}

function getLastUsedCreditsFromJsonl(filePath) {
  const resolved = path.resolve(filePath);

  if (!fs.existsSync(resolved)) {
    return null;
  }

  let text;
  try {
    text = fs.readFileSync(resolved, "utf8");
  } catch (error) {
    console.warn(
      `[WARN] Failed to read JSONL history from ${resolved}: ${error.message}`
    );
    return null;
  }

  if (!text.trim()) {
    return null;
  }

  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const raw = lines[i].trim();
    if (!raw) {
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      console.warn(
        `[WARN] Ignoring invalid JSONL line ${i + 1} in ${resolved}: ${error.message}`
      );
      continue;
    }

    if (Number.isFinite(parsed.usedCredits)) {
      return parsed.usedCredits;
    }

    console.warn(
      `[WARN] Ignoring JSONL line ${i + 1} in ${resolved}: usedCredits is missing or invalid.`
    );
  }

  return null;
}

module.exports = {
  appendJsonl,
  getLastUsedCreditsFromJsonl,
};
