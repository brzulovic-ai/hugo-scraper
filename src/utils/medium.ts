import * as cheerio from "cheerio";

const KNOWN_MEDIUM_PUBLICATION_HOSTS = new Set([
  "medium.com",
  "towardsdatascience.com",
  "betterprogramming.pub",
  "levelup.gitconnected.com",
  "javascript.plainenglish.io",
  "python.plainenglish.io",
  "aws.plainenglish.io",
  "plainenglish.io",
  "blog.devgenius.io",
  "pub.towardsai.net",
  "towardsai.net",
  "betterhumans.pub",
  "uxdesign.cc",
  "uxplanet.org",
  "proandroiddev.com",
  "itnext.io",
  "codeburst.io",
  "entrepreneurshandbook.co",
  "writingcooperative.com",
  "infosecwriteups.com",
  "systemweakness.com",
  "generativeai.pub",
  "ai.gopubby.com",
  "cantorsparadise.com",
  "baos.pub",
]);

const MEDIUM_PAYWALL_MARKERS = [
  /member-only story/i,
  /read the rest of this story with a free account/i,
  /become a member to read the full story/i,
  /get unlimited access to all of medium/i,
  /this story is for medium members only/i,
  /continue reading on medium/i,
  /unlock the full story/i,
  /sign up to discover human stories/i,
  /upgrade to read the full story/i,
  /already a member\?\s*sign in/i,
  /"islocked"\s*:\s*true/i,
  /"lockedpostsource"/i,
];

const CHALLENGE_OR_ERROR_MARKERS = [
  /just a moment\.\.\./i,
  /checking your browser before accessing/i,
  /enable javascript and cookies to continue/i,
  /attention required!\s*\|\s*cloudflare/i,
  /cf-browser-verification/i,
  /authenticationrequirederror/i,
  /bad ip reputation/i,
  /article not found on freedium/i,
  /unable to fetch medium article/i,
];

export interface MediumBypassCandidate {
  name: string;
  url: string;
  kind: "mirror-html" | "jina-text" | "direct-crawler";
  headers?: Record<string, string>;
}

/**
 * Checks whether a URL belongs to Medium or a well-known Medium custom publication domain.
 */
export function isMediumUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (hostname === "medium.com" || hostname.endsWith(".medium.com")) {
      return true;
    }
    return KNOWN_MEDIUM_PUBLICATION_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

/**
 * Detects whether fetched HTML was served by Medium (including custom-domain publications).
 */
export function isMediumHtml(html: string): boolean {
  if (!html) return false;
  return (
    /property=["']al:ios:app_name["'][^>]*content=["']Medium["']/i.test(html) ||
    /name=["']twitter:app:name:iphone["'][^>]*content=["']Medium["']/i.test(html) ||
    /window\.__APOLLO_STATE__/i.test(html) ||
    /cdn-client\.medium\.com/i.test(html) ||
    /miro\.medium\.com\/v2\//i.test(html)
  );
}

/**
 * Detects whether HTML or extracted text appears truncated by a Medium paywall / membership gate.
 */
export function isMediumPaywalledContent(content: string): boolean {
  if (!content) return false;
  return MEDIUM_PAYWALL_MARKERS.some((pattern) => pattern.test(content));
}

/**
 * Detects Cloudflare challenges, proxy auth errors, or mirror "not found" placeholders.
 */
export function isErrorOrChallengeHtml(content: string): boolean {
  if (!content) return true;
  const trimmed = content.trim();
  if (trimmed.length < 120) return true;
  if (trimmed.startsWith("{") && /"error"|"status"\s*:\s*4\d\d|"code"\s*:\s*4\d\d/i.test(trimmed)) {
    return true;
  }
  return CHALLENGE_OR_ERROR_MARKERS.some((pattern) => pattern.test(trimmed));
}

/**
 * Normalizes a Medium title by removing mirror or Medium UI suffixes.
 */
export function cleanMediumTitle(rawTitle: string): string {
  return (rawTitle || "")
    .replace(/\s*[-–|]\s*Freedium(?:\s*Mirror)?\s*$/i, "")
    .replace(/\s*[-–|]\s*ReadMedium\s*$/i, "")
    .replace(/\s*[-–|]\s*Scribe\s*$/i, "")
    .replace(/\s*\|\s*by\s+[^|]+\|\s*Medium\s*$/i, "")
    .replace(/\s*[-–|]\s*Medium\s*$/i, "")
    .trim();
}

/**
 * Builds ordered paywall-bypass candidate URLs/strategies for a Medium article URL.
 */
export function buildMediumBypassCandidates(targetUrl: string): MediumBypassCandidate[] {
  let normalizedUrl = targetUrl.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return [];
  }

  // Strip tracking query params (like ?source=...) while keeping clean path
  const cleanUrlObj = new URL(parsed.toString());
  const skParam = cleanUrlObj.searchParams.get("sk");
  cleanUrlObj.search = skParam ? `?sk=${encodeURIComponent(skParam)}` : "";
  cleanUrlObj.hash = "";
  const cleanUrl = cleanUrlObj.toString();

  const candidates: MediumBypassCandidate[] = [
    {
      name: "freedium-mirror.cfd",
      url: `https://freedium-mirror.cfd/${cleanUrl}`,
      kind: "mirror-html",
    },
    {
      name: "freedium.cfd",
      url: `https://freedium.cfd/${cleanUrl}`,
      kind: "mirror-html",
    },
    {
      name: "readmedium.com",
      url: `https://readmedium.com/${cleanUrl}`,
      kind: "mirror-html",
    },
  ];

  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (hostname === "medium.com" || hostname.endsWith(".medium.com")) {
    candidates.push({
      name: "scribe.rip",
      url: `https://scribe.rip${parsed.pathname}${cleanUrlObj.search}`,
      kind: "mirror-html",
    });
  }

  candidates.push(
    {
      name: "medium-social-referer",
      url: cleanUrl,
      kind: "direct-crawler",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "Referer": "https://t.co/",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    },
    {
      name: "jina-freedium",
      url: `https://r.jina.ai/https://freedium-mirror.cfd/${cleanUrl}`,
      kind: "jina-text",
    },
    {
      name: "jina-direct",
      url: `https://r.jina.ai/${cleanUrl}`,
      kind: "jina-text",
    },
    {
      name: "archive.today",
      url: `https://archive.today/latest/${cleanUrl}`,
      kind: "mirror-html",
    }
  );

  return candidates;
}

/**
 * Attempts to extract full article content from Medium's embedded JSON-LD or __APOLLO_STATE__ script tags.
 */
export function extractMediumStructuredContent(html: string): {
  title?: string;
  author?: string;
  metaDescription?: string;
  bodyText?: string;
} | null {
  if (!html) return null;
  const $ = cheerio.load(html);

  let title: string | undefined;
  let author: string | undefined;
  let metaDescription: string | undefined;
  const bodyChunks: string[] = [];

  // 1. Check JSON-LD scripts (articleBody / headline / author)
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        if (!title && typeof item.headline === "string") {
          title = cleanMediumTitle(item.headline);
        }
        if (!metaDescription && typeof item.description === "string") {
          metaDescription = item.description.trim();
        }
        if (!author && item.author) {
          if (typeof item.author === "string") author = item.author.trim();
          else if (typeof item.author?.name === "string") author = item.author.name.trim();
          else if (Array.isArray(item.author) && typeof item.author[0]?.name === "string") {
            author = item.author[0].name.trim();
          }
        }
        if (typeof item.articleBody === "string" && item.articleBody.trim().length > 200) {
          bodyChunks.push(item.articleBody.trim());
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  // 2. Check window.__APOLLO_STATE__ for full Paragraph entries
  const apolloMatch = html.match(/window\.__APOLLO_STATE__\s*=\s*(\{[\s\S]*?\})\s*(?:;|<\/script>)/);
  if (apolloMatch?.[1]) {
    try {
      const apollo = JSON.parse(apolloMatch[1]);
      if (apollo && typeof apollo === "object") {
        const paragraphs: string[] = [];
        let postIsLocked = false;

        for (const [key, val] of Object.entries<any>(apollo)) {
          if (!val || typeof val !== "object") continue;
          if (key.startsWith("Post:")) {
            if (!title && typeof val.title === "string") title = cleanMediumTitle(val.title);
            if (val.isLocked === true) postIsLocked = true;
          }
          if (key.startsWith("User:") && !author && typeof val.name === "string") {
            author = val.name.trim();
          }
          if (key.startsWith("Paragraph:") && typeof val.text === "string" && val.text.trim()) {
            const pType = String(val.type || "P").toUpperCase();
            const text = val.text.trim();
            if (pType === "H2" || pType === "H3" || pType === "H4") {
              paragraphs.push(`[Header ${pType.toLowerCase()}]: ${text}`);
            } else if (pType === "PRE") {
              paragraphs.push(`[Code/Snippet]: ${text}`);
            } else if (pType === "BQ" || pType === "PQ") {
              paragraphs.push(`> ${text}`);
            } else if (pType === "OLI" || pType === "ULI") {
              paragraphs.push(`[List Item]: ${text}`);
            } else {
              paragraphs.push(text);
            }
          }
        }

        // Only use Apollo paragraphs if we actually got substantial non-locked text
        const combinedApollo = paragraphs.join("\n\n");
        if (
          combinedApollo.length > 500 &&
          (!postIsLocked || combinedApollo.length > 1800) &&
          !isMediumPaywalledContent(combinedApollo)
        ) {
          bodyChunks.push(combinedApollo);
        }
      }
    } catch {
      // Ignore unparseable Apollo JSON
    }
  }

  const bestBody = bodyChunks.sort((a, b) => b.length - a.length)[0];
  if (!bestBody) return null;

  return {
    title,
    author,
    metaDescription,
    bodyText: bestBody,
  };
}

/**
 * Parses Jina Reader plain/markdown output (Title: ..., URL Source: ..., Markdown Content: ...).
 */
export function parseJinaReaderText(
  rawText: string,
  fallbackUrl: string
): { title: string; metaDescription: string; scrapedContent: string } | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (trimmed.length < 80) return null;

  // Reject JSON error payloads returned by r.jina.ai
  if (trimmed.startsWith("{") && /"code"\s*:|"status"\s*:|"AuthenticationRequiredError"/i.test(trimmed)) {
    return null;
  }

  const titleMatch = trimmed.match(/^Title:\s*(.+)$/m);
  const extractedTitle = titleMatch?.[1] ? cleanMediumTitle(titleMatch[1]) : "";
  const contentSplit = trimmed.split(/^Markdown Content:\s*$/m);
  const body = (contentSplit.length > 1 ? contentSplit.slice(1).join("\n").trim() : trimmed).trim();

  if (!body || body.length < 80) return null;

  return {
    title: extractedTitle || fallbackUrl,
    metaDescription: "Extracted via Remote Reader Proxy",
    scrapedContent: body.slice(0, 35000),
  };
}
