/* ═══════════════════════════════════════════════════════════════
   ensure-api-service — server-only supervisor bridge.

   The eKagajSetu API (Bun mini-service on port 3001) is normally
   started by the sandbox boot script. When that instance dies (or
   was never started because of a boot-order race), this module
   revives it as a DETACHED child of the long-lived Next.js dev
   server — the only process guaranteed to keep running for the
   whole session. Idempotent and cheap: a TCP port probe, a module
   singleton, and a spawn cooldown.

   Triggered from:
     • src/instrumentation.ts  (once per Next.js server start)
     • src/app/layout.tsx      (on fresh renders — heals mid-session)
   ═══════════════════════════════════════════════════════════════ */
import { spawn } from "node:child_process";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";

const API_PORT = Number(process.env.NEXT_PUBLIC_API_PORT ?? 3001);
const API_DIR = path.join(process.cwd(), "mini-services", "api");
/* lives under data/ which is *.log-ignored by the api .gitignore */
const LOG_FILE = path.join(API_DIR, "data", "api-service.log");
const SPAWN_COOLDOWN_MS = 15_000;

function isPortOpen(port: number, timeoutMs = 600): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    try {
      socket.connect(port, "127.0.0.1");
    } catch {
      finish(false);
    }
  });
}

let inflight: Promise<void> | null = null;
let lastSpawnAt = 0;

function spawnSupervisor(): void {
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  const logFd = fs.openSync(LOG_FILE, "a");
  /* Strip the Next.js dev server's own PORT — the API must bind its
     own port (3001) regardless of who spawned it. */
  const env = { ...process.env, PORT: String(API_PORT) } as NodeJS.ProcessEnv;
  const trySpawn = (bin: string) =>
    new Promise<boolean>((resolve) => {
      try {
        const child = spawn(bin, ["boot.ts"], {
          cwd: API_DIR,
          detached: true,
          stdio: ["ignore", logFd, logFd],
          env,
        });
        child.once("error", () => resolve(false));
        child.unref();
        resolve(true);
      } catch {
        resolve(false);
      }
    });
  void (async () => {
    if (await trySpawn("bun")) {
      console.log(`[ensure-api-service] boot supervisor spawned → ${LOG_FILE}`);
    } else if (await trySpawn("/usr/local/bin/bun")) {
      console.log(`[ensure-api-service] boot supervisor spawned (abs path) → ${LOG_FILE}`);
    } else {
      console.error("[ensure-api-service] could not spawn the API supervisor");
    }
    try {
      fs.closeSync(logFd);
    } catch {
      /* fd already closed with the child */
    }
  })();
}

/** Ensure the eKagajSetu API service is listening on its port; spawn
 *  the supervised boot wrapper when it is not. Safe to call often. */
export function ensureApiService(): Promise<void> {
  if (inflight) return inflight;
  const run = (async () => {
    try {
      if (await isPortOpen(API_PORT)) return; /* already serving */
      if (Date.now() - lastSpawnAt < SPAWN_COOLDOWN_MS) return;
      lastSpawnAt = Date.now();
      spawnSupervisor();
    } catch (error) {
      console.error("[ensure-api-service] unexpected failure:", error);
    }
  })();
  inflight = run;
  void run.finally(() => {
    inflight = null;
  });
  return run;
}
