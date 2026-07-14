function numberOrNull(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function requireObject(value, name) {
  if (!value || typeof value !== "object") {
    throw new Error(`Invalid entitlement payload: missing object ${name}`);
  }
}

function normalizeEntitlement(payload) {
  requireObject(payload, "root");
  requireObject(payload.quotas, "quotas");

  const quotas = payload.quotas;
  const limits = quotas.limits || {};
  const remaining = quotas.remaining || {};
  const premiumQuota = quotas.premiumInteractionsQuota || {};
  const chatQuota = quotas.chatQuota || {};
  const completionsQuota = quotas.completionsQuota || {};
  const overageQuota = quotas.overageQuota || {};

  return {
    plan: payload.plan || null,
    licenseType: payload.licenseType || null,
    resetDate: quotas.resetDate || null,
    resetDateUtc: quotas.resetDateUtc || null,
    overagesEnabled: Boolean(quotas.overagesEnabled),
    tokenBasedBillingEnabled: Boolean(quotas.tokenBasedBillingEnabled),
    limits: {
      premiumInteractions: numberOrNull(limits.premiumInteractions),
    },
    remaining: {
      premiumInteractions: numberOrNull(remaining.premiumInteractions),
      chatPercentage: numberOrNull(remaining.chatPercentage),
      premiumInteractionsPercentage: numberOrNull(
        remaining.premiumInteractionsPercentage
      ),
    },
    premiumInteractionsQuota: {
      total: numberOrNull(premiumQuota.total),
      used: numberOrNull(premiumQuota.used),
      percentRemaining: numberOrNull(premiumQuota.percentRemaining),
      hasQuota: Boolean(premiumQuota.hasQuota),
      unlimited: Boolean(premiumQuota.unlimited),
    },
    chatQuota: {
      total: numberOrNull(chatQuota.total),
      used: numberOrNull(chatQuota.used),
      percentRemaining: numberOrNull(chatQuota.percentRemaining),
      hasQuota: Boolean(chatQuota.hasQuota),
      unlimited: Boolean(chatQuota.unlimited),
    },
    completionsQuota: {
      total: numberOrNull(completionsQuota.total),
      used: numberOrNull(completionsQuota.used),
      percentRemaining: numberOrNull(completionsQuota.percentRemaining),
      hasQuota: Boolean(completionsQuota.hasQuota),
      unlimited: Boolean(completionsQuota.unlimited),
    },
    overageQuota: {
      permitted: Boolean(overageQuota.permitted),
      budget: overageQuota.budget ?? null,
      spend: overageQuota.spend ?? null,
      percentRemaining: numberOrNull(overageQuota.percentRemaining),
    },
    trialEligible: Boolean(payload.trial && payload.trial.eligible),
  };
}

module.exports = {
  normalizeEntitlement,
};
