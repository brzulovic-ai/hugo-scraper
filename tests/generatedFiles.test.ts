import { describe, it, expect } from "vitest";
import path from "path";
import {
  sanitizeSlugForFilename,
  stripLanguageSuffix,
  applyLanguageSlugSuffix,
  getTranscriptFileName,
  getMarkdownFileName,
  sanitizeGeneratedRelativePath,
  resolveConstrainedGeneratedPath,
} from "../src/utils/generatedFiles";

describe("generatedFiles helpers", () => {
  it("normalizes slugs safely for filenames", () => {
    expect(sanitizeSlugForFilename("My Cool Video!")).toBe("my-cool-video");
    expect(sanitizeSlugForFilename("  ---Hugo__Post 123---  ")).toBe("hugo__post-123");
    expect(sanitizeSlugForFilename("")).toBe("hugo-post");
    expect(sanitizeSlugForFilename("///")).toBe("hugo-post");
  });

  it("strips and applies _en / _fr language suffixes cleanly", () => {
    expect(stripLanguageSuffix("n8n-agents-ia_fr")).toBe("n8n-agents-ia");
    expect(stripLanguageSuffix("n8n-agents-ia_en")).toBe("n8n-agents-ia");
    expect(stripLanguageSuffix("n8n-agents-ia-bilingual")).toBe("n8n-agents-ia");
    expect(applyLanguageSlugSuffix("n8n-agents-ia", "fr")).toBe("n8n-agents-ia_fr");
    expect(applyLanguageSlugSuffix("n8n-agents-ia_fr", "en")).toBe("n8n-agents-ia_en");
  });

  it("generates matching .md and ._ts / ._fr_ts / ._en_ts companion filenames", () => {
    expect(getMarkdownFileName("n8n-agents-ia")).toBe("n8n-agents-ia.md");
    expect(getTranscriptFileName("n8n-agents-ia")).toBe("n8n-agents-ia._ts");
    expect(getMarkdownFileName("n8n-agents-ia", "fr")).toBe("n8n-agents-ia_fr.md");
    expect(getMarkdownFileName("n8n-agents-ia", "en")).toBe("n8n-agents-ia_en.md");
    expect(getTranscriptFileName("n8n-agents-ia", "fr")).toBe("n8n-agents-ia._fr_ts");
    expect(getTranscriptFileName("n8n-agents-ia", "en")).toBe("n8n-agents-ia._en_ts");
    expect(getTranscriptFileName("AI Agents: Deep Dive!")).toBe("ai-agents-deep-dive._ts");
  });

  it("accepts valid generated relative paths (.md, ._ts, ._en_ts, ._fr_ts, images/*.svg)", () => {
    expect(sanitizeGeneratedRelativePath("my-post.md")).toBe("my-post.md");
    expect(sanitizeGeneratedRelativePath("my-post_fr.md")).toBe("my-post_fr.md");
    expect(sanitizeGeneratedRelativePath("my-post_en.md")).toBe("my-post_en.md");
    expect(sanitizeGeneratedRelativePath("my-post._ts")).toBe("my-post._ts");
    expect(sanitizeGeneratedRelativePath("my-post._fr_ts")).toBe("my-post._fr_ts");
    expect(sanitizeGeneratedRelativePath("my-post._en_ts")).toBe("my-post._en_ts");
    expect(sanitizeGeneratedRelativePath("images/og-my-post.svg")).toBe("images/og-my-post.svg");
    expect(sanitizeGeneratedRelativePath("/my-post._ts")).toBe("my-post._ts");
  });

  it("rejects path traversal, invalid extensions, and arbitrary subdirectories", () => {
    expect(sanitizeGeneratedRelativePath("../etc/passwd")).toBeNull();
    expect(sanitizeGeneratedRelativePath("images/../../secret.md")).toBeNull();
    expect(sanitizeGeneratedRelativePath("nested/folder/post.md")).toBeNull();
    expect(sanitizeGeneratedRelativePath("script.js")).toBeNull();
    expect(sanitizeGeneratedRelativePath(".env")).toBeNull();
    expect(sanitizeGeneratedRelativePath("post.md\0.png")).toBeNull();
    expect(sanitizeGeneratedRelativePath("")).toBeNull();
  });

  it("resolves constrained paths strictly inside baseDir", () => {
    const baseDir = "/app/generated";
    expect(resolveConstrainedGeneratedPath(baseDir, "video-post._ts")).toBe(
      path.resolve(baseDir, "video-post._ts")
    );
    expect(resolveConstrainedGeneratedPath(baseDir, "video-post._fr_ts")).toBe(
      path.resolve(baseDir, "video-post._fr_ts")
    );
    expect(resolveConstrainedGeneratedPath(baseDir, "video-post._en_ts")).toBe(
      path.resolve(baseDir, "video-post._en_ts")
    );
    expect(resolveConstrainedGeneratedPath(baseDir, "images/og-video-post.svg")).toBe(
      path.resolve(baseDir, "images/og-video-post.svg")
    );
    expect(resolveConstrainedGeneratedPath(baseDir, "../secret.md")).toBeNull();
    expect(resolveConstrainedGeneratedPath(baseDir, "foo/bar._ts")).toBeNull();
  });
});
