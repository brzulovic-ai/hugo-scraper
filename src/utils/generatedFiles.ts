import path from "path";

export type GeneratedFileType = "markdown" | "transcript" | "og-image";
export type LanguageFileSuffix = "en" | "fr";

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
 * Removes trailing language suffixes (_en, _fr, -en, -fr, -bilingual, _bilingual) from a slug.
 */
export function stripLanguageSuffix(suggestedSlug: string): string {
  const clean = sanitizeSlugForFilename(suggestedSlug);
  const stripped = clean.replace(/(?:[_-](?:en|fr|bilingual))+$/i, "");
  return stripped || "hugo-post";
}

/**
 * Applies an optional _en or _fr suffix to a slug.
 */
export function applyLanguageSlugSuffix(suggestedSlug: string, langSuffix?: LanguageFileSuffix): string {
  if (!langSuffix) {
    return sanitizeSlugForFilename(suggestedSlug);
  }
  const base = stripLanguageSuffix(suggestedSlug);
  return `${base}_${langSuffix}`;
}

/**
 * Returns the transcript filename with ._ts, ._en_ts, or ._fr_ts extension for a given slug.
 */
export function getTranscriptFileName(suggestedSlug: string, langSuffix?: LanguageFileSuffix): string {
  if (langSuffix === "en") {
    return `${stripLanguageSuffix(suggestedSlug)}._en_ts`;
  }
  if (langSuffix === "fr") {
    return `${stripLanguageSuffix(suggestedSlug)}._fr_ts`;
  }
  return `${sanitizeSlugForFilename(suggestedSlug)}._ts`;
}

/**
 * Returns the markdown filename with .md extension (and optional _en / _fr suffix) for a given slug.
 */
export function getMarkdownFileName(suggestedSlug: string, langSuffix?: LanguageFileSuffix): string {
  return `${applyLanguageSlugSuffix(suggestedSlug, langSuffix)}.md`;
}

/**
 * Validates and normalizes a relative path under the generated output directory.
 * Only permits root `.md` / `._ts` / `._en_ts` / `._fr_ts` files or `images/*.svg` files.
 */
export function sanitizeGeneratedRelativePath(rawInput: string): string | null {
  if (!rawInput || typeof rawInput !== "string") return null;
  const normalized = rawInput.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\0")) {
    return null;
  }
  if (!/^(?:images\/)?[a-z0-9_-]+\.(?:md|_ts|_en_ts|_fr_ts|svg)$/i.test(normalized)) {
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
