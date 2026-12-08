/* ── R2Bucket adapter over the local filesystem (development) ────
   Objects live under <root>/<key>; each object also gets a sibling
   "<key>.meta.json" file (size, upload time, http metadata) so
   head()/list() behave like the real R2 API.
   ─────────────────────────────────────────────────────────────── */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type {
  R2Bucket,
  R2HTTPMetadata,
  R2ListOptions,
  R2Object,
  R2ObjectBody,
  R2Objects,
  R2PutOptions
} from '../types';

interface LocalMeta {
  key: string;
  size: number;
  uploaded: string;
  httpMetadata?: R2HTTPMetadata;
}

const META_SUFFIX = '.meta.json';

function etagFor(key: string, size: number, uploaded: Date): string {
  return `"${size.toString(16)}-${uploaded.getTime().toString(16)}-${key.length.toString(16)}"`;
}

async function toBytes(
  value: ArrayBuffer | ReadableStream | string | Blob | AsyncIterable<unknown>
): Promise<Uint8Array> {
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
  if (value instanceof ReadableStream) {
    const buffer = await new Response(value).arrayBuffer();
    return new Uint8Array(buffer);
  }
  // AsyncIterable chunks
  const chunks: Uint8Array[] = [];
  for await (const chunk of value) {
    chunks.push(chunk instanceof Uint8Array ? chunk : new TextEncoder().encode(String(chunk)));
  }
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export class R2Local implements R2Bucket {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
    mkdirSync(this.root, { recursive: true });
  }

  /** Resolve + sanitize a key to an absolute path inside the root. */
  private resolveKey(key: string): string {
    if (typeof key !== 'string' || key.length === 0) throw new Error(`Invalid R2 key: ${key}`);
    if (key.startsWith('/') || key.includes('\\') || key.includes('\0')) {
      throw new Error(`Invalid R2 key: ${key}`);
    }
    const segments = key.split('/');
    if (segments.some((s) => s === '' || s === '.' || s === '..')) {
      throw new Error(`Invalid R2 key: ${key}`);
    }
    const path = resolve(join(this.root, ...segments));
    if (path !== this.root && !path.startsWith(this.root + sep)) {
      throw new Error(`Invalid R2 key (escapes storage root): ${key}`);
    }
    return path;
  }

  private readMeta(path: string, key: string): LocalMeta | null {
    try {
      const parsed = JSON.parse(readFileSync(path + META_SUFFIX, 'utf8')) as LocalMeta;
      return parsed && parsed.key === key ? parsed : null;
    } catch {
      return null;
    }
  }

  private toR2Object(key: string, path: string, meta: LocalMeta | null, size: number, mtimeMs: number): R2Object {
    return {
      key,
      size: meta?.size ?? size,
      uploaded: meta ? new Date(meta.uploaded) : new Date(mtimeMs),
      httpMetadata: meta?.httpMetadata ?? {},
      etag: etagFor(key, meta?.size ?? size, meta ? new Date(meta.uploaded) : new Date(mtimeMs))
    };
  }

  async put(
    key: string,
    value: ArrayBuffer | ReadableStream | string | Blob | AsyncIterable<unknown>,
    options?: R2PutOptions
  ): Promise<R2Object> {
    const bytes = await toBytes(value);
    const path = this.resolveKey(key);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    const uploaded = new Date();
    const meta: LocalMeta = {
      key,
      size: bytes.byteLength,
      uploaded: uploaded.toISOString(),
      httpMetadata: options?.httpMetadata
    };
    writeFileSync(path + META_SUFFIX, JSON.stringify(meta));
    return {
      key,
      size: bytes.byteLength,
      uploaded,
      httpMetadata: options?.httpMetadata ?? {},
      etag: etagFor(key, bytes.byteLength, uploaded)
    };
  }

  async get(key: string): Promise<R2ObjectBody | null> {
    const path = this.resolveKey(key);
    if (!existsSync(path) || !statSync(path).isFile()) return null;
    const meta = this.readMeta(path, key);
    const stats = statSync(path);
    const object = this.toR2Object(key, path, meta, stats.size, stats.mtimeMs);
    return { ...object, body: Bun.file(path).stream() };
  }

  async head(key: string): Promise<R2Object | null> {
    const path = this.resolveKey(key);
    if (!existsSync(path) || !statSync(path).isFile()) return null;
    const meta = this.readMeta(path, key);
    const stats = statSync(path);
    return this.toR2Object(key, path, meta, stats.size, stats.mtimeMs);
  }

  async delete(key: string): Promise<void> {
    const path = this.resolveKey(key);
    rmSync(path, { force: true });
    rmSync(path + META_SUFFIX, { force: true });
  }

  async list(options: R2ListOptions = {}): Promise<R2Objects> {
    const prefix = options.prefix ?? '';
    const limit = Math.min(Math.max(options.limit ?? 1000, 1), 1000);
    const keys = this.collectKeys()
      .filter((k) => k.startsWith(prefix))
      .sort();

    let start = 0;
    if (options.cursor) {
      const index = keys.indexOf(options.cursor);
      start = index >= 0 ? index + 1 : keys.filter((k) => k < (options.cursor as string)).length;
    }

    const page = keys.slice(start, start + limit);
    const objects = page.map((key) => {
      const path = this.resolveKey(key);
      const meta = this.readMeta(path, key);
      const stats = statSync(path);
      return this.toR2Object(key, path, meta, stats.size, stats.mtimeMs);
    });
    const truncated = start + limit < keys.length;
    return {
      objects,
      truncated,
      cursor: truncated && page.length > 0 ? page[page.length - 1] : undefined
    };
  }

  private collectKeys(dir: string = this.root, acc: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        this.collectKeys(full, acc);
      } else if (entry.isFile() && !entry.name.endsWith(META_SUFFIX)) {
        acc.push(relative(this.root, full).split(sep).join('/'));
      }
    }
    return acc;
  }
}
