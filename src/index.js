const { readConfig } = require("./config");
const { getEntitlement } = require("./githubEntitlementClient");
const { normalizeEntitlement } = require("./normalizeEntitlement");
const {
  appendJsonl,
  getLastUsedCreditsFromJsonl,
} = require("./storeJsonl");
const { transformToCloudbaseRecord } = require("./transformToCloudbaseRecord");
const { saveToCloudbaseFunction } = require("./cloudbaseFunctionClient");

function nowMeta() {
  const d = new Date();
  return {
    timestampUtc: d.toISOString(),
    timestampLocal: d.toLocaleString("sv-SE", { hour12: false }),
  };
}

function parseArgs(argv) {
  return {
    once: argv.includes("--once"),
  };
}

async function collectOnce(config) {
  const raw = await getEntitlement(config);
  const normalized = normalizeEntitlement(raw);

  const meta = nowMeta();
  const cloudbaseRecord = transformToCloudbaseRecord(
    normalized,
    meta.timestampUtc
  );

  const previousUsedCredits = getLastUsedCreditsFromJsonl(config.outputPath);
  appendJsonl(config.outputPath, cloudbaseRecord);

  const hasPrevious = Number.isFinite(previousUsedCredits);
  const unchangedUsedCredits =
    hasPrevious && previousUsedCredits === cloudbaseRecord.usedCredits;

  const cloudbaseResult = unchangedUsedCredits
    ? {
        skipped: true,
        reason: "unchanged_used_credits",
      }
    : await saveToCloudbaseFunction(config, cloudbaseRecord);

  if (cloudbaseResult.skipped && cloudbaseResult.reason === "unchanged_used_credits") {
    console.log(
      `[SKIP] usedCredits unchanged (${cloudbaseRecord.usedCredits}); local JSONL saved, skip CloudBase upload.`
    );
  } else if (cloudbaseResult.skipped) {
    console.warn("[WARN] CLOUD_FUNCTION_URL is not configured; skipped CloudBase upload.");
  } else if (!cloudbaseResult.success) {
    console.error(
      `[ERROR] CloudBase upload failed after retries: ${cloudbaseResult.error.message}`
    );
  } else {
    console.log(`[OK] Saved CloudBase daily record: ${cloudbaseRecord._id}`);
  }

  const used = normalized.premiumInteractionsQuota.used;
  const total = normalized.limits.premiumInteractions;
  const resetDate = normalized.resetDate;

  console.log(
    `[OK] Saved snapshot. premiumInteractions used/total: ${used}/${total}, resetDate: ${resetDate}`
  );
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const config = readConfig();

  if (args.once) {
    await collectOnce(config);
    return;
  }

  const intervalMs = config.pollIntervalMinutes * 60 * 1000;
  console.log(
    `[START] Polling every ${config.pollIntervalMinutes} minutes. Output: ${config.outputPath}`
  );

  let running = false;
  let timer = null;

  const tick = async () => {
    if (running) {
      console.warn("[WARN] Previous cycle still running, skip this tick.");
      return;
    }

    running = true;
    try {
      await collectOnce(config);
    } catch (err) {
      console.error(`[ERROR] ${err.message}`);
    } finally {
      running = false;
    }
  };

  await tick();
  timer = setInterval(tick, intervalMs);

  const shutdown = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    console.log("[STOP] Collector stopped.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

run().catch((err) => {
  console.error(`[FATAL] ${err.message}`);
  process.exit(1);
});
