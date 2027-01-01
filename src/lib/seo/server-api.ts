/* Server-side read helper for public SEO data.
 *
 * On Cloudflare Workers the API Worker is reached through the existing
 * service binding (`API`) — never through a same-zone public URL, which
 * would be a self-subrequest. Local builds/dev fall back to the API
 * mini-service on port 3001. Every failure is soft: callers fall back
 * to the bundled content dictionary.
 */
export async function fetchPublicApi<T>(
  path: string,
  timeoutMs = 1800,
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let hadBinding = false;
    try {
      const { getCloudflareContext } = await import("@opennextjs/cloudflare");
      const env = getCloudflareContext().env as unknown as {
        API?: {
          fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
        };
      };
      const api = env.API;
      if (api && typeof api.fetch === "function") {
        hadBinding = true;
        const res = await api.fetch(
          new Request(`https://ekagajsetu.com${path}`, {
            headers: { Accept: "application/json" },
          }),
          { signal: controller.signal },
        );
        if (res.ok) return (await res.json()) as T;
        return null;
      }
    } catch {
      /* Not running in a Cloudflare request context (local dev/build). */
    }

    if (!hadBinding) {
      const res = await fetch(`http://127.0.0.1:3001${path}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.ok) return (await res.json()) as T;
    }
  } catch {
    /* API temporarily unreachable — fall back to static content. */
  } finally {
    clearTimeout(timer);
  }

  return null;
}
