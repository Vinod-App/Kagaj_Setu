/* ═══════════════════════════════════════════════════════════════
   Next.js instrumentation — runs once per server process start.

   Guarantees the eKagajSetu API mini-service (Bun, port 3001) is
   brought up even when the sandbox boot launcher missed it (the
   cold-start file-restoration race). The ensure is idempotent —
   a port probe that no-ops when the service already listens.
   ═══════════════════════════════════════════════════════════════ */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { ensureApiService } = await import("./lib/ensure-api-service");
    void ensureApiService();
  } catch (error) {
    console.error("[instrumentation] ensure-api-service failed:", error);
  }
}
