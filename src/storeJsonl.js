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

module.exports = {
  appendJsonl,
};
