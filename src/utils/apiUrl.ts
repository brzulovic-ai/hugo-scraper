/**
 * Resolves the deployment base path when the app is served behind a subpath
 * reverse proxy (e.g., Nginx `location /hugo` with `sub_filter` rewriting
 * `href="/"` and `src="/"` to `href="/hugo/"` and `src="/hugo/"`).
 */
export function extractBasePathFromAssetPaths(assetPaths: string[]): string {
  for (const raw of assetPaths) {
    if (!raw || typeof raw !== "string") continue;
    let candidate = raw.trim();
    if (/^https?:\/\//i.test(candidate)) {
      try {
        candidate = new URL(candidate).pathname;
      } catch {
        continue;
      }
    }
    const match = candidate.match(/^(.*?)\/(?:assets|src|@vite)\//);
    if (match) {
      const prefix = match[1].replace(/\/+$/, "");
      if (prefix && prefix !== ".") {
        return prefix.startsWith("/") ? prefix : `/${prefix}`;
      }
      if (prefix === "") {
        return "";
      }
    }
  }
  return "";
}

export function resolveBasePathFromLocation(pathname: string): string {
  if (!pathname || pathname === "/") return "";
  const cleaned = pathname
    .replace(/\/index\.html$/i, "")
    .replace(/\/+$/, "");
  if (!cleaned || cleaned === "/") return "";
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

export function getApiBasePath(): string {
  if (typeof document !== "undefined") {
    const baseEl = document.querySelector("base[href]");
    const baseHref = baseEl?.getAttribute("href");
    if (baseHref && baseHref !== "/") {
      const normalizedBase = resolveBasePathFromLocation(baseHref);
      if (normalizedBase) return normalizedBase;
    }

    const assetEls = Array.from(
      document.querySelectorAll('script[src], link[rel="stylesheet"][href]')
    );
    const assetAttrs = assetEls
      .map((el) => el.getAttribute("src") || el.getAttribute("href") || "")
      .filter(Boolean);

    if (assetAttrs.length > 0) {
      const fromAssets = extractBasePathFromAssetPaths(assetAttrs);
      if (fromAssets) return fromAssets;
    }
  }

  if (typeof window !== "undefined" && window.location?.pathname) {
    return resolveBasePathFromLocation(window.location.pathname);
  }

  return "";
}

/**
 * Prefixes an API path (e.g. `/api/gemini/status`) with the active reverse-proxy
 * subpath (e.g. `/hugo/api/gemini/status`) when mounted under a subpath.
 */
export function apiUrl(path: string, basePathOverride?: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const basePath =
    basePathOverride !== undefined ? basePathOverride : getApiBasePath();
  if (!basePath) return normalizedPath;
  if (
    normalizedPath === basePath ||
    normalizedPath.startsWith(`${basePath}/`)
  ) {
    return normalizedPath;
  }
  return `${basePath}${normalizedPath}`;
}
