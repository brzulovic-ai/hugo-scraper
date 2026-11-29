import path from "path";

export type GeneratedFileType = "markdown" | "transcript" | "og-image";

/**
 * Normalizes a post slug into a safe filename base.
 */
export function sanitizeSlugForFilename(suggestedSlug: string): string {
  return (
    (suggestedSlug || "hugo-post")
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "hugo-post"
  );
}

/**
 * Returns the transcript filename with ._ts extension for a given slug.
 */
export function getTranscriptFileName(suggestedSlug: string): string {
  return `${sanitizeSlugForFilename(suggestedSlug)}._ts`;
}

/**
 * Returns the markdown filename with .md extension for a given slug.
 */
export function getMarkdownFileName(suggestedSlug: string): string {
  return `${sanitizeSlugForFilename(suggestedSlug)}.md`;
}

/**
 * Validates and normalizes a relative path under the generated output directory.
 * Only permits root `.md` / `._ts` files or `images/*.svg` files.
 */
export function sanitizeGeneratedRelativePath(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== "string") return null;
  const normalized = rawInput.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\0")) {
    return null;
  }
  if (!/^(?:images\/)?[a-z0-9_-]+\.(?:md|_ts|svg)$/i.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Resolves a validated relative path inside a base directory with strict boundary checking.
 */
export function resolveConstrainedGeneratedPath(baseDir: string, relativePath: string): string | null {
  const safeRelative = sanitizeGeneratedRelativePath(relativePath);
  if (!safeRelative) return null;

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeRelative);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}
