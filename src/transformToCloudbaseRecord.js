const SHANGHAI_TIME_ZONE = "Asia/Shanghai";

function datePartsInShanghai(timestampUtc) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = Object.fromEntries(
    formatter
      .formatToParts(new Date(timestampUtc))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
  };
}

function formatQueriedAt(timestampUtc) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: SHANGHAI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  return `${formatter.format(new Date(timestampUtc)).replace(" ", "T")}+08:00`;
}

function transformToCloudbaseRecord(normalized, timestampUtc) {
  const usedCredits = normalized.premiumInteractionsQuota.used;
  if (!Number.isFinite(usedCredits)) {
    throw new Error("Cannot save CloudBase record: used premium interactions is unavailable");
  }

  const { year, month, day } = datePartsInShanghai(timestampUtc);
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return {
    _id: date,
    date,
    year,
    month,
    day,
    usedCredits,
    queriedAt: formatQueriedAt(timestampUtc),
  };
}

module.exports = {
  transformToCloudbaseRecord,
};