import { describe, it, expect } from "vitest";
import {
  getExpectedPostFiles,
  getMissingPostFiles,
  getMissingPostsFromHistory,
} from "../src/utils/postFiles";
import { GeneratedFileEntry, HistoryItem, HugoPost } from "../src/types";

function makePost(overrides: Partial<HugoPost> = {}): HugoPost {
  return {
    title: "Test Post",
    description: "Description",
    suggestedSlug: "test-post",
    categories: ["Tech"],
    tags: ["hugo"],
    hugoFrontMatter: "---\ntitle: \"Test Post\"\n---",
    markdownContent: "# Hello",
    summary: "Summary",
    hugoFullFile: "---\ntitle: \"Test Post\"\n---\n\n# Hello\n",
    originalUrl: "https://example.com/post",
    scrapedTitle: "Test Post",
    date: "2026-11-30",
    author: "Author",
    ...overrides,
  };
}

function makeFileEntry(relativePath: string): GeneratedFileEntry {
  return {
    fileName: relativePath.split("/").pop() || relativePath,
    relativePath,
    path: `/app/generated/${relativePath}`,
    directory: "/app/generated",
    type: relativePath.endsWith(".svg")
      ? "og-image"
      : relativePath.includes("_ts")
      ? "transcript"
      : "markdown",
    sizeBytes: 120,
    createdAt: "2026-11-30T00:00:00.000Z",
    modifiedAt: "2026-11-30T00:00:00.000Z",
    downloadUrl: `/api/generated-files/download?file=${encodeURIComponent(relativePath)}`,
  };
}

describe("postFiles helpers for localStorage -> /app/generated sync", () => {
  it("computes expected files for standard and bilingual posts", () => {
    expect(getExpectedPostFiles(makePost())).toEqual({
      cleanSlug: "test-post",
      baseSlug: "test-post",
      langSuffix: undefined,
      mdFileName: "test-post.md",
      transcriptFileName: null,
      ogImageRelativePath: "images/og-test-post.svg",
    });

    expect(
      getExpectedPostFiles(
        makePost({
          suggestedSlug: "video-demo_fr",
          rawTranscript: "00:00 Intro",
        })
      )
    ).toEqual({
      cleanSlug: "video-demo_fr",
      baseSlug: "video-demo",
      langSuffix: "fr",
      mdFileName: "video-demo_fr.md",
      transcriptFileName: "video-demo._fr_ts",
      ogImageRelativePath: "images/og-video-demo_fr.svg",
    });
  });

  it("detects missing .md, ._ts, and OG image files compared to /app/generated", () => {
    const post = makePost({
      suggestedSlug: "yt-guide",
      rawTranscript: "00:00 Hello",
    });

    expect(getMissingPostFiles(post, [])).toEqual([
      "yt-guide.md",
      "yt-guide._ts",
      "images/og-yt-guide.svg",
    ]);

    expect(
      getMissingPostFiles(post, [
        makeFileEntry("yt-guide.md"),
        makeFileEntry("images/og-yt-guide.svg"),
      ])
    ).toEqual(["yt-guide._ts"]);

    expect(
      getMissingPostFiles(post, [
        makeFileEntry("yt-guide.md"),
        makeFileEntry("yt-guide._ts"),
        makeFileEntry("images/og-yt-guide.svg"),
      ])
    ).toEqual([]);
  });

  it("collects unique missing posts across localStorage history", () => {
    const history: HistoryItem[] = [
      {
        id: "1",
        timestamp: 1000,
        url: "https://example.com/a",
        post: makePost({ suggestedSlug: "post-a" }),
        options: {
          author: "A",
          tone: "informative",
          language: "french",
          customCategories: "",
          customTags: "",
          model: "gemini-flash-lite-latest",
          remoteCapability: "google-free",
        },
      },
      {
        id: "2",
        timestamp: 2000,
        url: "https://example.com/b",
        post: makePost({ suggestedSlug: "post-b", rawTranscript: "00:00 Hi" }),
        options: {
          author: "A",
          tone: "informative",
          language: "french",
          customCategories: "",
          customTags: "",
          model: "gemini-flash-lite-latest",
          remoteCapability: "google-free",
        },
      },
    ];

    const existing = [
      makeFileEntry("post-a.md"),
      makeFileEntry("images/og-post-a.svg"),
    ];

    const summary = getMissingPostsFromHistory(history, existing);
    expect(summary.posts.map((p) => p.suggestedSlug)).toEqual(["post-b"]);
    expect(summary.totalMissingFiles).toBe(3);
  });
});
