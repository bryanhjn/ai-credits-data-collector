const HttpProxyAgent = require("http-proxy-agent").HttpProxyAgent;
const HttpsProxyAgent = require("https-proxy-agent").HttpsProxyAgent;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createProxyAgent(url, httpProxy, httpsProxy) {
  if (!httpProxy && !httpsProxy) {
    return undefined;
  }

  const isHttps = url.startsWith("https");
  const proxyUrl = isHttps ? httpsProxy : httpProxy;

  if (!proxyUrl) {
    return undefined;
  }

  if (isHttps) {
    return new HttpsProxyAgent(proxyUrl);
  } else {
    return new HttpProxyAgent(proxyUrl);
  }
}

async function fetchWithTimeout(url, options, timeoutMs, agent) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const fetchOptions = {
      ...options,
      signal: controller.signal,
    };

    if (agent) {
      fetchOptions.agent = agent;
    }

    return await fetch(url, fetchOptions);
  } finally {
    clearTimeout(timer);
  }
}

function buildHeaders(cookie) {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
    "X-Requested-With": "XMLHttpRequest",
    Referer: "https://github.com/settings/copilot/features",
    Cookie: cookie,
  };
}

function logAttemptFailure({
  attempt,
  totalAttempts,
  reason,
  status,
  nextDelayMs,
}) {
  const statusPart = Number.isFinite(status) ? ` status=${status}` : "";
  const nextPart =
    Number.isFinite(nextDelayMs) && nextDelayMs > 0
      ? `, retryIn=${nextDelayMs}ms`
      : ", no more retries";

  console.error(
    `[ERROR] GitHub entitlement attempt ${attempt}/${totalAttempts} failed:${statusPart} ${reason}${nextPart}`
  );
}

async function getEntitlement(config) {
  const headers = buildHeaders(config.cookie);
  const totalAttempts = Math.max(1, config.retryCount);
  const agent = createProxyAgent(
    config.entitlementUrl,
    config.httpProxy,
    config.httpsProxy
  );

  let lastError = null;

  for (let i = 1; i <= totalAttempts; i += 1) {
    let response;

    try {
      response = await fetchWithTimeout(
        config.entitlementUrl,
        {
          method: "GET",
          headers,
        },
        config.requestTimeoutMs,
        agent
      );

    } catch (err) {
      lastError = err;
      const canRetry = i < totalAttempts;
      const backoff = canRetry ? config.retryDelayMs * i : null;
      const isAbort = err && err.name === "AbortError";
      const reason = isAbort
        ? `request timed out after ${config.requestTimeoutMs}ms`
        : String(err && err.message ? err.message : err);

      logAttemptFailure({
        attempt: i,
        totalAttempts,
        reason,
        nextDelayMs: backoff,
      });

      if (!canRetry) {
        break;
      }

      await sleep(backoff);
      continue;
    }

    if (response.status === 304) {
      const error = new Error(
        "Received 304 Not Modified. Remove local cache headers and retry."
      );
      const canRetry = i < totalAttempts;
      const backoff = canRetry ? config.retryDelayMs * i : null;
      lastError = error;

      logAttemptFailure({
        attempt: i,
        totalAttempts,
        reason: error.message,
        status: response.status,
        nextDelayMs: backoff,
      });

      if (!canRetry) {
        throw error;
      }

      await sleep(backoff);
      continue;
    }

    if (!response.ok) {
      const body = await response.text();
      const error = new Error(
        `GitHub entitlement request failed: HTTP ${response.status}. Body: ${body.slice(
          0,
          300
        )}`
      );
      const canRetry = i < totalAttempts;
      const backoff = canRetry ? config.retryDelayMs * i : null;
      lastError = error;

      logAttemptFailure({
        attempt: i,
        totalAttempts,
        reason: error.message,
        status: response.status,
        nextDelayMs: backoff,
      });

      if (!canRetry) {
        throw error;
      }

      await sleep(backoff);
      continue;
    }

    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (parseError) {
      const error = new Error(
        `Expected JSON response but got invalid payload: ${text.slice(0, 300)}`
      );
      const canRetry = i < totalAttempts;
      const backoff = canRetry ? config.retryDelayMs * i : null;
      lastError = error;

      logAttemptFailure({
        attempt: i,
        totalAttempts,
        reason: error.message,
        status: response.status,
        nextDelayMs: backoff,
      });

      if (!canRetry) {
        throw error;
      }

      await sleep(backoff);
      continue;
    }

    return json;
  }

  throw lastError || new Error("Unknown error when requesting entitlement");
}

module.exports = {
  getEntitlement,
};
