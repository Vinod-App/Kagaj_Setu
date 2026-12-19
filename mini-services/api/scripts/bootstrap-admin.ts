/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — Super Admin bootstrap (one-time, env-protected)

   No default admin password exists anywhere in this codebase.
   The FIRST Super Admin account is created through this command:

     1. Ensure migrations are applied:   bun run db:migrate:local
     2. Set the environment (or .env):
          BOOTSTRAP_TOKEN=<random secret you generated>
          BOOTSTRAP_EMAIL=<admin email>
          BOOTSTRAP_PASSWORD=<strong password>   (generated+printed
                                                 when omitted)
     3. Run:  bun run bootstrap

   Server-side guarantees (POST /api/v1/auth/bootstrap):
     • Requires BOOTSTRAP_TOKEN set in the API environment and a
       timing-safe match with the request.
     • Works ONLY while zero super_admin accounts exist — the
       endpoint is permanently closed afterwards (409).
     • The whole action is audit-logged (auth.bootstrap).
   ═══════════════════════════════════════════════════════════════ */

export {}; // module scope — isolates script-level declarations

const API_URL = process.env.BOOTSTRAP_API_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;
const SETUP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? '';
const EMAIL = process.env.BOOTSTRAP_EMAIL ?? '';
const PASSWORD = process.env.PASSWORD ?? process.env.BOOTSTRAP_PASSWORD ?? '';
const FULL_NAME = process.env.BOOTSTRAP_FULL_NAME ?? 'eKagajSetu Super Admin';

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function randomPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(20));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('') + '!7K';
}

async function main(): Promise<void> {
  if (!SETUP_TOKEN) fail('BOOTSTRAP_TOKEN is not set — generate one with: openssl rand -base64 32');
  if (!EMAIL) fail('BOOTSTRAP_EMAIL is not set');
  const password = PASSWORD || randomPassword();

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        setup_token: SETUP_TOKEN,
        email: EMAIL,
        password,
        full_name: FULL_NAME
      })
    });
  } catch (error) {
    fail(`Cannot reach the API at ${API_URL} — is the server running? (${String(error)})`);
  }

  const json = (await res.json()) as {
    success: boolean;
    data?: { user?: { email: string | null }; bootstrapped?: boolean };
    error?: { code: string; message: string };
  };

  if (!res.ok || !json.success) {
    fail(`Bootstrap rejected (${res.status} ${json.error?.code ?? ''}): ${json.error?.message ?? 'unknown error'}`);
  }

  console.log('✓ Super Admin created:', json.data?.user?.email ?? EMAIL);
  if (!PASSWORD) {
    console.log('  Generated password (shown once, store it safely):');
    console.log(`    ${password}`);
  }
  console.log('  Bootstrap is now permanently closed for this database.');
}

main();
