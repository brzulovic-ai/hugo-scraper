import { describe, it, expect } from "vitest";
import {
  normalizeLiteLLMBaseUrl,
  buildLiteLLMModelScanUrls,
  buildLiteLLMChatUrls,
  extractLiteLLMModelsFromPayload,
  formatProxyFetchError,
  formatEndpointHostLabel
} from "../src/utils/litellm";

describe("LiteLLM Proxy utilities", () => {
  it("normalizes HTTPS DDNS URLs and strips trailing slashes or endpoint paths", () => {
    expect(normalizeLiteLLMBaseUrl("https://litellm.brzulovicai.ip-ddns.com/")).toBe(
      "https://litellm.brzulovicai.ip-ddns.com"
    );
    expect(normalizeLiteLLMBaseUrl("https://litellm.brzulovicai.ip-ddns.com/v1/models")).toBe(
      "https://litellm.brzulovicai.ip-ddns.com/v1"
    );
    expect(normalizeLiteLLMBaseUrl("https://litellm.brzulovicai.ip-ddns.com/v1/chat/completions")).toBe(
      "https://litellm.brzulovicai.ip-ddns.com/v1"
    );
    expect(normalizeLiteLLMBaseUrl("192.168.1.17:4100")).toBe("http://192.168.1.17:4100");
    expect(normalizeLiteLLMBaseUrl("litellm.brzulovicai.ip-ddns.com")).toBe(
      "https://litellm.brzulovicai.ip-ddns.com"
    );
    expect(normalizeLiteLLMBaseUrl("d")).toBe("http://192.168.1.17:4100");
    expect(normalizeLiteLLMBaseUrl("MY_LITELLM_BASE_URL")).toBe("http://192.168.1.17:4100");
    expect(normalizeLiteLLMBaseUrl("http://litellm:4000")).toBe("http://litellm:4000");
  });

  it("builds model scan URLs including /v1/models, /models, and /model/info", () => {
    expect(buildLiteLLMModelScanUrls("https://litellm.brzulovicai.ip-ddns.com")).toEqual([
      "https://litellm.brzulovicai.ip-ddns.com/v1/models",
      "https://litellm.brzulovicai.ip-ddns.com/models",
      "https://litellm.brzulovicai.ip-ddns.com/model/info"
    ]);
    expect(buildLiteLLMModelScanUrls("https://litellm.brzulovicai.ip-ddns.com/v1")).toEqual([
      "https://litellm.brzulovicai.ip-ddns.com/v1/models",
      "https://litellm.brzulovicai.ip-ddns.com/models",
      "https://litellm.brzulovicai.ip-ddns.com/model/info"
    ]);
  });

  it("builds chat completion candidate URLs cleanly", () => {
    expect(buildLiteLLMChatUrls("https://litellm.brzulovicai.ip-ddns.com")).toEqual([
      "https://litellm.brzulovicai.ip-ddns.com/v1/chat/completions",
      "https://litellm.brzulovicai.ip-ddns.com/chat/completions"
    ]);
  });

  it("extracts models from /v1/models and /model/info payloads", () => {
    expect(
      extractLiteLLMModelsFromPayload({
        data: [{ id: "gpt-4o" }, { id: "claude-3-7-sonnet" }, { id: "gpt-4o" }]
      })
    ).toEqual(["claude-3-7-sonnet", "gpt-4o"]);

    expect(
      extractLiteLLMModelsFromPayload({
        data: [
          { model_name: "local-qwen", litellm_params: { model: "ollama/qwen2.5" } },
          { model_name: "fast-groq", litellm_params: { model: "groq/llama-3.3-70b" } }
        ]
      })
    ).toEqual(["fast-groq", "local-qwen"]);
  });

  it("formats fetch cause codes and timeouts cleanly", () => {
    const err = Object.assign(new Error("fetch failed"), {
      cause: { code: "ENOTFOUND", message: "getaddrinfo ENOTFOUND litellm.brzulovicai.ip-ddns.com" }
    });
    expect(formatProxyFetchError(err)).toContain("ENOTFOUND");
    expect(formatProxyFetchError(err)).toContain("DNS lookup failed");

    const timeoutErr = Object.assign(new Error("The operation was aborted due to timeout"), {
      name: "TimeoutError"
    });
    expect(formatProxyFetchError(timeoutErr, "https://litellm.brzulovicai.ip-ddns.com/v1/models")).toContain(
      "Connection timed out"
    );
  });

  it("extracts display host labels cleanly", () => {
    expect(formatEndpointHostLabel("https://litellm.brzulovicai.ip-ddns.com")).toBe(
      "litellm.brzulovicai.ip-ddns.com"
    );
    expect(formatEndpointHostLabel("http://192.168.1.17:4100")).toBe("192.168.1.17:4100");
  });
});
