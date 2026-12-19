/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — LibreOffice headless DOCX → PDF converter.

   Local Bun runtime implementation behind the docxpdf-registry.
   `soffice --headless --convert-to pdf` loads the real OOXML
   (fonts via fontconfig — Baloo + Noto Devanagari are installed
   at /home/z/.local/share/fonts) and exports a vector PDF whose
   layout matches Word: same A4 page, margins, tabs, paragraph
   indents, bold/italic/underline runs and signature spacing.

   Invocations are SERIALIZED through a promise queue — concurrent
   soffice launches on one user profile corrupt each other. A
   dedicated isolated profile dir avoids clashing with any desktop
   LibreOffice instance.
   ═══════════════════════════════════════════════════════════════ */
import { spawn } from 'node:child_process';
import { promises as fsp } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { AppError } from '../errors';

const SOFFICE_TIMEOUT_MS = 90_000;

function resolveSoffice(): string | null {
  if (process.env.KS_SOFFICE) return process.env.KS_SOFFICE;
  if (process.platform === 'win32') {
    /* Windows: per-machine install (Program Files), per-user install
       (LocalAppData\Programs), then PATH. Prefer soffice.com — the
       console launcher that waits for the conversion to finish —
       over soffice.exe, whose GUI launcher can detach. */
    const roots = [
      process.env.ProgramFiles ?? 'C:\\Program Files',
      process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
      process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs') : '',
      'D:\\'
    ].filter(Boolean);
    const candidates: string[] = [];
    for (const root of roots) {
      candidates.push(join(root, 'LibreOffice', 'program', 'soffice.com'));
      candidates.push(join(root, 'LibreOffice', 'program', 'soffice.exe'));
    }
    for (const c of candidates) if (existsSync(c)) return c;
    return 'soffice.com'; /* last resort: PATH search by spawn */
  }
  const candidates = ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/soffice'];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

/** Serialized queue — one soffice conversion at a time. */
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => { /* keep the queue alive after failures */ });
  return run;
}

async function runSoffice(docxPath: string, outDir: string): Promise<string> {
  const bin = resolveSoffice();
  if (!bin) throw new AppError('PDF_ERROR', 'LibreOffice (soffice) is not installed on this runtime');
  /* Isolated LibreOffice profile under the OS temp dir — a file:// URL
     built from the real path (the old hardcoded file:///tmp/... only
     works on Linux; Windows needs file:///C:/...). */
  const profileDir = join(tmpdir(), 'ks-lo-profile');
  await fsp.mkdir(profileDir, { recursive: true });
  const profileUrl = pathToFileURL(profileDir).href;
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, [
      '--headless', '--norestore', '--nologo', '--nolockcheck',
      `-env:UserInstallation=${profileUrl}`,
      '--convert-to', 'pdf:writer_pdf_Export',
      '--outdir', outDir,
      docxPath
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new AppError('PDF_TIMEOUT', 'DOCX→PDF conversion timed out'));
    }, SOFFICE_TIMEOUT_MS);
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new AppError('PDF_ERROR', `soffice failed to launch: ${err.message}`));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        const base = basename(docxPath).replace(/\.docx$/i, '');
        const pdfPath = join(outDir, `${base}.pdf`);
        /* The Windows soffice.exe launcher can return before the
           soffice.bin worker has written the PDF — poll briefly for
           the output instead of racing it. */
        const started = Date.now();
        const poll = () => {
          if (existsSync(pdfPath)) resolve(pdfPath);
          else if (Date.now() - started > 20_000) reject(new AppError('PDF_ERROR', 'DOCX→PDF conversion produced no PDF output', { details: [stderr.slice(0, 800)] }));
          else setTimeout(poll, 250);
        };
        poll();
      } else {
        reject(new AppError('PDF_ERROR', `DOCX→PDF conversion failed (exit ${code})`, { details: [stderr.slice(0, 800)] }));
      }
    });
  });
}

/** DOCX bytes → PDF bytes through LibreOffice (serialized). */
export async function sofficeDocxToPdf(docxBytes: Uint8Array): Promise<Uint8Array> {
  return enqueue(async () => {
    const dir = await fsp.mkdtemp(join(tmpdir(), 'ks-docx2pdf-'));
    try {
      const docxPath = join(dir, 'document.docx');
      await fsp.writeFile(docxPath, docxBytes);
      const pdfPath = await runSoffice(docxPath, dir);
      const bytes = await (globalThis as { Bun?: { file(p: string): { arrayBuffer(): Promise<ArrayBuffer> } } }).Bun!.file(pdfPath).arrayBuffer();
      return new Uint8Array(bytes);
    } finally {
      await fsp.rm(dir, { recursive: true, force: true }).catch(() => { /* best effort */ });
    }
  });
}
