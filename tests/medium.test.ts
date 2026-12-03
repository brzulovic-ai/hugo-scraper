import { describe, it, expect } from "vitest";
import {
  isMediumUrl,
  isMediumHtml,
  isMediumPaywalledContent,
  isErrorOrChallengeHtml,
  cleanMediumTitle,
  buildMediumBypassCandidates,
  extractMediumStructuredContent,
  parseJinaReaderText,
} from "../src/utils/medium";

describe("Medium paywall detection & bypass helpers", () => {
  it("identifies medium.com, subdomains, and known Medium publications", () => {
    expect(isMediumUrl("https://medium.com/@author/some-article-123")).toBe(true);
    expect(isMediumUrl("https://engineering.medium.com/scaling-postgres-abc")).toBe(true);
    expect(isMediumUrl("https://towardsdatascience.com/transformers-explained-999")).toBe(true);
    expect(isMediumUrl("https://levelup.gitconnected.com/clean-ts-123")).toBe(true);
    expect(isMediumUrl("https://example.com/blog/hello")).toBe(false);
  });

  it("identifies custom-domain Medium sites from HTML metadata", () => {
    const customDomainHtml = `
      <html>
        <head>
          <meta property="al:ios:app_name" content="Medium" />
          <script>window.__APOLLO_STATE__ = {};</script>
        </head>
        <body><article>Hello</article></body>
      </html>
    `;
    expect(isMediumHtml(customDomainHtml)).toBe(true);
    expect(isMediumHtml("<html><body><article>Plain blog</article></body></html>")).toBe(false);
  });

  it("detects Medium paywall markers while ignoring clean articles", () => {
    expect(isMediumPaywalledContent("Member-only story. Become a member to read the full story.")).toBe(true);
    expect(isMediumPaywalledContent("Read the rest of this story with a free account.")).toBe(true);
    expect(isMediumPaywalledContent("A complete deep dive into distributed consensus algorithms with benchmarks.")).toBe(false);
  });

  it("rejects Cloudflare challenges and Jina JSON error payloads", () => {
    expect(isErrorOrChallengeHtml("<html><title>Just a moment...</title><body>Checking your browser before accessing</body></html>")).toBe(true);
    expect(isErrorOrChallengeHtml('{"data":null,"code":401,"name":"AuthenticationRequiredError","status":40103}')).toBe(true);
    expect(isErrorOrChallengeHtml(`<html><body><article>${"Paragraph content ".repeat(20)}</article></body></html>`)).toBe(false);
  });

  it("cleans mirror suffixes from article titles", () => {
    expect(cleanMediumTitle("Scaling Distributed Queues - Freedium")).toBe("Scaling Distributed Queues");
    expect(cleanMediumTitle("Kubernetes Patterns | by Jane Doe | Medium")).toBe("Kubernetes Patterns");
    expect(cleanMediumTitle("Rust Async Internals – Medium")).toBe("Rust Async Internals");
  });

  it("builds ordered bypass candidates stripping tracking params but keeping sk", () => {
    const candidates = buildMediumBypassCandidates(
      "https://medium.com/@dev/my-post-abc?source=feed---------&sk=friend123"
    );
    expect(candidates.map((c) => c.name)).toEqual([
      "freedium-mirror.cfd",
      "freedium.cfd",
      "readmedium.com",
      "scribe.rip",
      "medium-social-referer",
      "jina-freedium",
      "jina-direct",
      "archive.today",
    ]);
    expect(candidates[0].url).toBe(
      "https://freedium-mirror.cfd/https://medium.com/@dev/my-post-abc?sk=friend123"
    );
    expect(candidates[3].url).toBe("https://scribe.rip/@dev/my-post-abc?sk=friend123");

    const customPubCandidates = buildMediumBypassCandidates("https://towardsdatascience.com/my-post-xyz");
    expect(customPubCandidates.some((c) => c.name === "scribe.rip")).toBe(false);
  });

  it("extracts structured paragraphs from Medium __APOLLO_STATE__ or JSON-LD", () => {
    const longParagraph = "Detailed technical analysis of streaming SQL pipelines and checkpointing internals. ".repeat(10);
    const htmlWithApollo = `
      <html>
        <head></head>
        <body>
          <script>
            window.__APOLLO_STATE__ = {
              "User:u1": { "name": "Alice Engineer" },
              "Post:p1": { "title": "Streaming SQL Internals - Freedium", "isLocked": false },
              "Paragraph:1": { "type": "H2", "text": "Architecture Overview" },
              "Paragraph:2": { "type": "P", "text": ${JSON.stringify(longParagraph)} }
            };
          </script>
        </body>
      </html>
    `;
    const extracted = extractMediumStructuredContent(htmlWithApollo);
    expect(extracted).not.toBeNull();
    expect(extracted?.title).toBe("Streaming SQL Internals");
    expect(extracted?.author).toBe("Alice Engineer");
    expect(extracted?.bodyText).toContain("[Header h2]: Architecture Overview");
    expect(extracted?.bodyText).toContain("Detailed technical analysis");
  });

  it("parses Jina Reader output for Title and rejects auth errors", () => {
    const jinaOk = `Title: Deep Dive into WebAssembly | Medium
URL Source: https://medium.com/foo

Markdown Content:
${"WebAssembly unlocks portable near-native speed across browser and server runtimes. ".repeat(4)}`;
    const parsed = parseJinaReaderText(jinaOk, "https://medium.com/foo");
    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe("Deep Dive into WebAssembly");
    expect(parsed?.scrapedContent).toContain("WebAssembly unlocks");

    const jinaErr = '{"data":null,"code":401,"name":"AuthenticationRequiredError","status":40103}';
    expect(parseJinaReaderText(jinaErr, "https://medium.com/foo")).toBeNull();
  });
});
