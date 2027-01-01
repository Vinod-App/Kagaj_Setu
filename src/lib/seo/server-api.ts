/* Server-side read helper for public SEO data.
 *
 * On Cloudflare Workers the API Worker is reached through the existing
 * service binding (`API`) — never through a same-zone public URL, which
 * would be a self-subrequest. Local builds/dev fall back to the API
 * mini-service on port 3001. Every failure is soft: callers fall back
 * to the bundled content dictionary.
 */
interface ApiBinding {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

interface ApiAttempt<T> {
  value: T | null;
  hadBinding: boolean;
}

async function attemptFetch<T>(path: string, timeoutMs: number): Promise<ApiAttempt<T>> {
  let hadBinding = false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let api: ApiBinding | undefined;
    try {
      const { getCloudflareContext } = await import("@opennextjs/cloudflare");
      const env = getCloudflareContext().env as unknown as { API?: ApiBinding };
      api = env.API;
    } catch {
      /* Not running in a Cloudflare request context (local dev/build). */
    }

    if (api && typeof api.fetch === "function") {
      hadBinding = true;
      const res = await api.fetch(
        new Request(`https://ekagajsetu.com${path}`, {
          headers: { Accept: "application/json" },
        }),
        { signal: controller.signal },
      );
      if (res.ok) return { value: (await res.json()) as T, hadBinding: true };
      return { value: null, hadBinding: true };
    }

    const res = await fetch(`http://127.0.0.1:3001${path}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.ok) return { value: (await res.json()) as T, hadBinding };
  } catch {
    /* Transient binding/network/timeout failure — retried by caller. */
  } finally {
    clearTimeout(timer);
  }

  return { value: null, hadBinding };
}

export async function fetchPublicApi<T>(
  path: string,
  timeoutMs = 4000,
): Promise<T | null> {
  /* A cold API Worker isolate or a dropped binding request can fail
     transiently. One retry prevents a sitemap/landing page from
     silently dropping live services and falling back to the bundled
     catalogue. Two failed attempts still fail soft. */
  const first = await attemptFetch<T>(path, timeoutMs);
  if (first.value !== null) return first.value;

  const retry = await attemptFetch<T>(path, Math.min(timeoutMs, 2500));
  return retry.value;
}
