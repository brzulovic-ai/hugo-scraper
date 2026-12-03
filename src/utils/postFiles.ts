import { GeneratedFileEntry, HistoryItem, HugoPost } from "../types";

export type PostLangSuffix = "en" | "fr";

export interface ExpectedPostFiles {
  cleanSlug: string;
  baseSlug: string;
  langSuffix?: PostLangSuffix;
  mdFileName: string;
  transcriptFileName: string | null;
  ogImageRelativePath: string;
}

export function sanitizeSlugBrowser(suggestedSlug: string): string {
  return (
    (suggestedSlug || "hugo-post")
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "hugo-post"
  );
}

export function stripLangSuffixBrowser(suggestedSlug: string): string {
  const clean = sanitizeSlugBrowser(suggestedSlug);
  const stripped = clean.replace(/(?:[_-](?:en|fr|bilingual))+$/i, "");
  return stripped || "hugo-post";
}

export function detectPostLangSuffix(post: Pick<HugoPost, "suggestedSlug" | "transcriptFileName">): PostLangSuffix | undefined {
  const clean = sanitizeSlugBrowser(post.suggestedSlug || "hugo-post");
  if (clean.endsWith("_fr")) return "fr";
  if (clean.endsWith("_en")) return "en";
  if (post.transcriptFileName?.endsWith("._fr_ts")) return "fr";
  if (post.transcriptFileName?.endsWith("._en_ts")) return "en";
  return undefined;
}

/**
 * Computes the expected /app/generated relative filenames for a HugoPost.
 */
export function getExpectedPostFiles(post: HugoPost): ExpectedPostFiles {
  const cleanSlug = sanitizeSlugBrowser(post.suggestedSlug || post.title || "hugo-post");
  const langSuffix = detectPostLangSuffix(post);
  const baseSlug = stripLangSuffixBrowser(cleanSlug);
  const mdFileName = `${cleanSlug}.md`;

  const hasTranscriptContent = Boolean(
    (post.rawTranscript && post.rawTranscript.trim()) ||
    post.transcriptFileName ||
    post.savedTranscriptPath ||
    (post.markdownContent &&
      (post.markdownContent.includes("## Transcription complète") ||
        post.markdownContent.includes("## Full Video Transcript")))
  );

  let transcriptFileName: string | null = null;
  if (hasTranscriptContent) {
    if (
      post.transcriptFileName &&
      /^[a-z0-9_-]+\.(?:_ts|_en_ts|_fr_ts)$/i.test(post.transcriptFileName)
    ) {
      transcriptFileName = post.transcriptFileName;
    } else if (langSuffix === "fr") {
      transcriptFileName = `${baseSlug}._fr_ts`;
    } else if (langSuffix === "en") {
      transcriptFileName = `${baseSlug}._en_ts`;
    } else {
      transcriptFileName = `${cleanSlug}._ts`;
    }
  }

  return {
    cleanSlug,
    baseSlug,
    langSuffix,
    mdFileName,
    transcriptFileName,
    ogImageRelativePath: `images/og-${cleanSlug}.svg`,
  };
}

/**
 * Returns the list of expected relative file paths missing from /app/generated for a given post.
 */
export function getMissingPostFiles(
  post: HugoPost,
  existingFiles: GeneratedFileEntry[]
): string[] {
  const existingSet = new Set(existingFiles.map((f) => f.relativePath));
  const expected = getExpectedPostFiles(post);
  const missing: string[] = [];

  if (!existingSet.has(expected.mdFileName)) {
    missing.push(expected.mdFileName);
  }
  if (expected.transcriptFileName && !existingSet.has(expected.transcriptFileName)) {
    missing.push(expected.transcriptFileName);
  }
  if (!existingSet.has(expected.ogImageRelativePath)) {
    missing.push(expected.ogImageRelativePath);
  }

  return missing;
}

/**
 * Collects unique posts from localStorage history that are missing at least one file in /app/generated.
 */
export function getMissingPostsFromHistory(
  historyItems: HistoryItem[],
  existingFiles: GeneratedFileEntry[]
): { posts: HugoPost[]; totalMissingFiles: number } {
  const seenSlugs = new Set<string>();
  const postsToSave: HugoPost[] = [];
  let totalMissingFiles = 0;

  for (const item of historyItems) {
    if (!item?.post) continue;
    const expected = getExpectedPostFiles(item.post);
    if (seenSlugs.has(expected.cleanSlug)) continue;
    seenSlugs.add(expected.cleanSlug);

    const missing = getMissingPostFiles(item.post, existingFiles);
    if (missing.length > 0) {
      postsToSave.push(item.post);
      totalMissingFiles += missing.length;
    }
  }

  return { posts: postsToSave, totalMissingFiles };
}
