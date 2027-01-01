/* eKagajSetu web worker wrapper (Cloudflare).
 *
 * The Next.js client calls the API same-origin at /api/v1 (cookie
 * auth + CSRF double-submit require same-origin), while the API is
 * its own Worker (kagazsetu-api). This thin wrapper sits in front of
 * the OpenNext-generated worker: /api/* is forwarded to the API
 * worker through a service binding (same-origin from the browser's
 * point of view — cookies/CSRF work unchanged), everything else is
 * served by Next.js/OpenNext.
 *
 * Build first:  bunx opennextjs-cloudflare build
 * (produces .open-next/worker.js, imported below)
 */
import nextWorker from "./.open-next/worker.js";

interface Env {
  API: Fetcher;
  [key: string]: unknown;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    /* Canonical production origin: https://ekagajsetu.com.
       Redirect plain HTTP and the www host before touching the app. */
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (!isLocal) {
      let changed = false;
      if (url.protocol !== "https:") {
        url.protocol = "https:";
        changed = true;
      }
      if (url.hostname.startsWith("www.")) {
        url.hostname = url.hostname.slice(4);
        changed = true;
      }
      if (changed) {
        return Response.redirect(url.toString(), 301);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return env.API.fetch(request);
    }
    const next = nextWorker as unknown as {
      fetch: (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;
    };
    return next.fetch(request, env, ctx);
  },
};
