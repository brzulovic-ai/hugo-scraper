import { describe, it, expect } from "vitest";
import {
  extractBasePathFromAssetPaths,
  resolveBasePathFromLocation,
  apiUrl,
} from "../src/utils/apiUrl";

describe("apiUrl subpath reverse proxy utilities", () => {
  it("extracts subpath prefix from Nginx sub_filter-rewritten asset URLs", () => {
    expect(
      extractBasePathFromAssetPaths(["/hugo/assets/index-abc123.js"])
    ).toBe("/hugo");
    expect(
      extractBasePathFromAssetPaths(["/hugo/src/main.tsx"])
    ).toBe("/hugo");
    expect(
      extractBasePathFromAssetPaths(["https://example.com/blog-gen/assets/main.js"])
    ).toBe("/blog-gen");
  });

  it("returns empty string for root-hosted asset URLs", () => {
    expect(extractBasePathFromAssetPaths(["/assets/index-abc123.js"])).toBe("");
    expect(extractBasePathFromAssetPaths(["/src/main.tsx"])).toBe("");
  });

  it("resolves base path from window.location.pathname", () => {
    expect(resolveBasePathFromLocation("/")).toBe("");
    expect(resolveBasePathFromLocation("/hugo/")).toBe("/hugo");
    expect(resolveBasePathFromLocation("/hugo")).toBe("/hugo");
    expect(resolveBasePathFromLocation("/hugo/index.html")).toBe("/hugo");
  });

  it("prefixes /api/... paths cleanly without double prefixing", () => {
    expect(apiUrl("/api/gemini/status", "")).toBe("/api/gemini/status");
    expect(apiUrl("/api/gemini/status", "/hugo")).toBe("/hugo/api/gemini/status");
    expect(apiUrl("api/generated-files", "/hugo")).toBe("/hugo/api/generated-files");
    expect(apiUrl("/hugo/api/gemini/status", "/hugo")).toBe("/hugo/api/gemini/status");
  });
});
