/* ═══════════════════════════════════════════════════════════════
   Template engine — PDF renderer (server-side WeasyPrint bridge)

   writePdf(html) spawns the python3 WeasyPrint helper, writes the
   HTML to a temp file and returns the PDF bytes. WeasyPrint shapes
   Devanagari through Pango/HarfBuzz — conjuncts and matras render
   exactly; fonts are embedded as subsets. Not a screenshot pipeline.
   ═══════════════════════════════════════════════════════════════ */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { promises as fsp } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { AppError } from '../errors';

/* Python interpreter: KS_PYTHON wins; otherwise prefer a venv that has
   WeasyPrint installed (the deployment image ships one at
   /home/z/.venv) over the bare system python. */
function resolvePython(): string {
  if (process.env.KS_PYTHON) return process.env.KS_PYTHON;
  const candidates = ['/home/z/.venv/bin/python3', '/usr/local/bin/python3', 'python3'];
  for (const c of candidates) {
    if (c === 'python3') return c;
    if (existsSync(c)) return c;
  }
  return 'python3';
}
const PYTHON = resolvePython();
const PDF_TIMEOUT_MS = 60_000;

/** Locate scripts/pdfgen.py — works under the service entrypoint and in eval contexts. */
function pdfgenPath(): string {
  if (process.env.KS_PDFGEN && existsSync(process.env.KS_PDFGEN)) return process.env.KS_PDFGEN;
  const candidates = [
    join(import.meta.dir ?? '.', '..', '..', 'scripts', 'pdfgen.py'),
    resolve(process.cwd(), 'scripts', 'pdfgen.py')
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return candidates[0];
}

function runPdfgen(htmlPath: string, pdfPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [pdfgenPath(), htmlPath, pdfPath], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stderr = '';
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.stdout.on('data', () => { /* weasyprint is quiet */ });
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new AppError('PDF_TIMEOUT', 'PDF rendering timed out'));
    }, PDF_TIMEOUT_MS);
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new AppError('PDF_ERROR', `PDF renderer unavailable: ${err.message}`));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new AppError('PDF_ERROR', `PDF rendering failed (exit ${code})`, { details: [stderr.slice(0, 800)] }));
    });
  });
}

/** HTML string → PDF bytes. */
export async function htmlToPdfBytes(html: string): Promise<Uint8Array> {
  const dir = await fsp.mkdtemp(join(tmpdir(), 'ks-pdf-'));
  const htmlPath = join(dir, 'doc.html');
  const pdfPath = join(dir, 'doc.pdf');
  try {
    await fsp.writeFile(htmlPath, html, 'utf8');
    await runPdfgen(htmlPath, pdfPath);
    const bytes = await Bun.file(pdfPath).arrayBuffer();
    return new Uint8Array(bytes);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => { /* best effort */ });
  }
}
