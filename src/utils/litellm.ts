export const DEFAULT_LITELLM_BASE_URL = "http://192.168.1.17:4100";

const PLACEHOLDER_VALUES = new Set([
  "my_litellm_base_url",
  "my_litellm_api_key",
  "your_litellm_url",
  "none",
  "null",
  "undefined"
]);

/**
 * Checks whether a normalized URL has a valid, routable-looking hostname
 * (IP, localhost, Docker service with explicit scheme/port, or dotted domain).
 */
export function isValidLiteLLMUrlCandidate(rawUrl?: string): boolean {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed || PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) {
    return false;
  }

  const hasExplicitScheme = /^https?:\/\//i.test(trimmed);
  const hasPort = /:\d+(?:\/|$)/.test(trimmed);

  try {
    const withScheme = hasExplicitScheme
      ? trimmed
      : `${
          /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|\[::1\]|host\.docker\.internal)/i.test(trimmed) ||
          hasPort
            ? "http"
            : "https"
        }://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = (parsed.hostname || "").toLowerCase();
    if (!host) return false;
    if (host === "localhost" || host === "host.docker.internal") return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return true;
    // Dotted domain like litellm.brzulovicai.ip-ddns.com (TLD at least 2 chars)
    if (/\.[a-z0-9-]{2,}$/i.test(host)) return true;
    // Docker internal service name if explicit scheme or explicit port was given (e.g. http://litellm:4000)
    if ((hasExplicitScheme || hasPort) && host.length >= 2) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Normalizes a user- or env-provided LiteLLM Proxy base URL.
 * - Trims whitespace and trailing slashes
 * - Ignores invalid/placeholder values (like "d") in favor of fallbackUrl
 * - Adds http:// (for localhost/private IPs/port-only hosts) or https:// if protocol is omitted
 * - Strips accidental full endpoint suffixes (/chat/completions, /v1/models, /models, /model/info)
 */
export function normalizeLiteLLMBaseUrl(
  rawUrl?: string,
  fallbackUrl: string = DEFAULT_LITELLM_BASE_URL
): string {
  let trimmed = (rawUrl || "").trim();
  if (!trimmed || !isValidLiteLLMUrlCandidate(trimmed)) {
    trimmed = fallbackUrl.trim();
  }

  // Add missing scheme if user typed a bare host/IP like "192.168.1.17:4100" or "litellm.example.com"
  if (!/^https?:\/\//i.test(trimmed)) {
    const isLocalHostOrPrivateIp =
      /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|\[::1\]|host\.docker\.internal)/i.test(trimmed) ||
      /:\d+(?:\/|$)/.test(trimmed);
    trimmed = `${isLocalHostOrPrivateIp ? "http" : "https"}://${trimmed}`;
  }

  trimmed = trimmed.replace(/\/+$/, "");

  // Strip accidental full API paths if pasted into the Base URL field
  trimmed = trimmed
    .replace(/\/chat\/completions$/i, "")
    .replace(/\/v1\/models$/i, "/v1")
    .replace(/\/models$/i, "")
    .replace(/\/model\/info$/i, "");

  return trimmed.replace(/\/+$/, "");
}

/**
 * Returns ordered candidate URLs for scanning available models on a LiteLLM Proxy.
 */
export function buildLiteLLMModelScanUrls(normalizedBaseUrl: string): string[] {
  const cleanBase = normalizedBaseUrl.replace(/\/+$/, "");
  const candidates = cleanBase.endsWith("/v1")
    ? [
        `${cleanBase}/models`,
        `${cleanBase.slice(0, -3)}/models`,
        `${cleanBase.slice(0, -3)}/model/info`
      ]
    : [
        `${cleanBase}/v1/models`,
        `${cleanBase}/models`,
        `${cleanBase}/model/info`
      ];

  return Array.from(new Set(candidates));
}

/**
 * Returns ordered candidate URLs for OpenAI-compatible chat completions on LiteLLM Proxy.
 */
export function buildLiteLLMChatUrls(normalizedBaseUrl: string): string[] {
  const cleanBase = normalizedBaseUrl.replace(/\/+$/, "");
  const candidates = cleanBase.endsWith("/v1")
    ? [`${cleanBase}/chat/completions`, `${cleanBase.slice(0, -3)}/chat/completions`]
    : [`${cleanBase}/v1/chat/completions`, `${cleanBase}/chat/completions`];

  return Array.from(new Set(candidates));
}

/**
 * Extracts and deduplicates model names/routes from OpenAI /v1/models or LiteLLM /model/info payloads.
 */
export function extractLiteLLMModelsFromPayload(payload: any): string[] {
  let rawModels: string[] = [];

  const mapEntry = (m: any): string => {
    if (typeof m === "string") return m.trim();
    if (!m || typeof m !== "object") return "";
    return String(m.model_name || m.id || m.name || m.model || "").trim();
  };

  if (payload && Array.isArray(payload.data)) {
    rawModels = payload.data.map(mapEntry).filter(Boolean);
  } else if (payload && Array.isArray(payload.models)) {
    rawModels = payload.models.map(mapEntry).filter(Boolean);
  } else if (Array.isArray(payload)) {
    rawModels = payload.map(mapEntry).filter(Boolean);
  }

  return Array.from(new Set<string>(rawModels)).sort((a, b) => a.localeCompare(b));
}

/**
 * Formats Node/Bun fetch errors into actionable diagnostics including err.cause details.
 */
export function formatProxyFetchError(err: any, targetUrl?: string): string {
  const name = String(err?.name || "");
  const message = String(err?.message || "").trim();
  const causeCode = String(err?.cause?.code || err?.code || "").trim();
  const causeMessage = String(err?.cause?.message || "").trim();

  if (name === "TimeoutError" || name === "AbortError" || causeCode === "UND_ERR_CONNECT_TIMEOUT") {
    return `Connection timed out${targetUrl ? ` reaching ${targetUrl}` : ""}${causeCode ? ` (${causeCode})` : ""}`;
  }

  const tlsHints: Record<string, string> = {
    DEPTH_ZERO_SELF_SIGNED_CERT: "Self-signed TLS certificate rejected",
    SELF_SIGNED_CERT_IN_CHAIN: "Self-signed TLS certificate in chain",
    UNABLE_TO_VERIFY_LEAF_SIGNATURE: "Unable to verify TLS certificate chain",
    CERT_HAS_EXPIRED: "TLS certificate has expired",
    ERR_TLS_CERT_ALTNAME_INVALID: "TLS certificate hostname mismatch",
    ENOTFOUND: "DNS lookup failed for hostname",
    ECONNREFUSED: "Connection refused by remote host/port",
    EHOSTUNREACH: "Host unreachable from server network",
    ENETUNREACH: "Network unreachable from server",
    ETIMEDOUT: "TCP connection timed out"
  };

  const hint = causeCode && tlsHints[causeCode] ? tlsHints[causeCode] : "";
  const detailParts = [
    hint,
    causeCode && !hint ? causeCode : "",
    causeMessage && causeMessage !== message ? causeMessage : ""
  ].filter(Boolean);

  if (detailParts.length > 0) {
    const codePrefix = causeCode ? `[${causeCode}] ` : "";
    const detail = detailParts.join(" — ");
    return message && message !== "fetch failed"
      ? `${codePrefix}${message}: ${detail}`
      : `${codePrefix}${detail}`;
  }

  return message || "Connection failed to LiteLLM Proxy";
}

/**
 * Extracts a clean display host (hostname[:port]) from a proxy URL for compact UI labels.
 */
export function formatEndpointHostLabel(
  rawUrl?: string,
  fallback: string = "192.168.1.17:4100"
): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed || !isValidLiteLLMUrlCandidate(trimmed)) return fallback;
  try {
    const normalized = normalizeLiteLLMBaseUrl(trimmed);
    return new URL(normalized).host || trimmed;
  } catch {
    return trimmed.replace(/^https?:\/\//i, "").replace(/\/+$/, "") || fallback;
  }
}
