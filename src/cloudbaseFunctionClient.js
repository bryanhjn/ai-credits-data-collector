function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function diagnosticHeaders(headers) {
  const values = [];

  for (const [name, value] of headers.entries()) {
    if (
      name === "server" ||
      name === "via" ||
      name === "x-request-id" ||
      name === "x-tcb-request-id" ||
      name.startsWith("x-cloudbase-")
    ) {
      values.push(`${name}=${value}`);
    }
  }

  return values.length > 0 ? ` Headers: ${values.join(", ")}.` : "";
}

async function postRecord(functionUrl, token, record, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = {
      "Content-Type": "application/json",
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(functionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(record),
      signal: controller.signal,
    });
    const body = await response.text();

    if (!response.ok) {
      throw new Error(
        `CloudBase function request failed: HTTP ${response.status}. URL: ${response.url}. Body: ${body.slice(0, 300)}.${diagnosticHeaders(
          response.headers
        )}`
      );
    }

    let result;
    try {
      result = JSON.parse(body);
    } catch (error) {
      throw new Error(`CloudBase function returned invalid JSON: ${body.slice(0, 300)}`);
    }

    if (!result.success) {
      throw new Error(result.error || "CloudBase function did not confirm the save");
    }
  } finally {
    clearTimeout(timer);
  }
}

async function saveToCloudbaseFunction(config, record) {
  if (!config.cloudFunctionUrl) {
    return { skipped: true };
  }

  if (!config.cloudFunctionToken) {
    return {
      success: false,
      error: new Error("CLOUD_FUNCTION_TOKEN is required when CLOUD_FUNCTION_URL is configured"),
    };
  }

  const attempts = config.cloudFunctionRetryCount + 1;
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await postRecord(
        config.cloudFunctionUrl,
        config.cloudFunctionToken,
        record,
        config.cloudFunctionTimeoutMs
      );
      return { success: true };
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await sleep(config.cloudFunctionRetryDelayMs * attempt);
      }
    }
  }

  return { success: false, error: lastError };
}

module.exports = {
  saveToCloudbaseFunction,
};