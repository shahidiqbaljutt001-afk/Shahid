import type { PagesEnv, R2Bucket } from './cfTypes.ts';

export type R2Target = 'rooms' | 'gifts';

export const ALLOWED_IMAGE_EXTS: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export const ALLOWED_GIFT_MEDIA_EXTS: Record<string, { mime: string; mediaType: 'video' | 'image' }> = {
  '.mp4': { mime: 'video/mp4', mediaType: 'video' },
  '.webm': { mime: 'video/webm', mediaType: 'video' },
  '.mov': { mime: 'video/quicktime', mediaType: 'video' },
  '.gif': { mime: 'image/gif', mediaType: 'image' },
  '.png': { mime: 'image/png', mediaType: 'image' },
  '.webp': { mime: 'image/webp', mediaType: 'image' },
  '.jpg': { mime: 'image/jpeg', mediaType: 'image' },
  '.jpeg': { mime: 'image/jpeg', mediaType: 'image' },
};

export function resolveR2Bucket(env: PagesEnv, target: R2Target): R2Bucket | null {
  return target === 'rooms' ? (env.ROOMS_BUCKET ?? null) : (env.GIFTS_BUCKET ?? null);
}

export function resolveR2PublicUrl(env: PagesEnv, target: R2Target, key: string): string {
  const base =
    target === 'rooms'
      ? (env.R2_ROOMS_PUBLIC_URL || '').trim()
      : (env.R2_GIFTS_PUBLIC_URL || '').trim();
  if (base) return `${base.replace(/\/$/, '')}/${key}`;
  return `/api/r2/${target}/${key}`;
}

export async function putR2Buffer(
  env: PagesEnv,
  target: R2Target,
  folder: string,
  filename: string,
  bytes: Uint8Array,
  contentType: string
): Promise<{ key: string; url: string }> {
  const bucket = resolveR2Bucket(env, target);
  if (!bucket) {
    throw new Error(
      `Cloudflare R2 binding "${target === 'rooms' ? 'ROOMS_BUCKET' : 'GIFTS_BUCKET'}" is not bound in Cloudflare Pages.`
    );
  }
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const key = `${cleanFolder}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${cleanName}`;

  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=604800',
    },
  });

  return { key, url: resolveR2PublicUrl(env, target, key) };
}

export async function serveR2Response(env: PagesEnv, target: R2Target, key: string): Promise<Response> {
  const cleanKey = key.replace(/^\/+/, '');
  if (!cleanKey || cleanKey.includes('..')) {
    return new Response(JSON.stringify({ error: 'Invalid media key.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const bucket = resolveR2Bucket(env, target);
  if (!bucket) {
    return new Response(JSON.stringify({ error: 'R2 storage bucket not configured.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const obj = await bucket.get(cleanKey);
  if (!obj) {
    return new Response(JSON.stringify({ error: 'Media object not found.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.get('Content-Type')) {
    headers.set('Content-Type', 'application/octet-stream');
  }
  headers.set('Cache-Control', 'public, max-age=604800');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(obj.body, { status: 200, headers });
}

export function detectImageExt(filename: string, mimeType: string): string {
  const lowerName = filename.trim().toLowerCase();
  const dot = lowerName.lastIndexOf('.');
  const extFromName = dot >= 0 ? lowerName.slice(dot) : '';
  if (ALLOWED_IMAGE_EXTS[extFromName]) return extFromName;
  const mime = mimeType.toLowerCase();
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  if (mime.includes('gif')) return '.gif';
  if (mime.includes('jpeg') || mime.includes('jpg')) return '.jpg';
  return '';
}

export async function readUploadBytes(
  request: Request,
  defaultName = 'upload.bin'
): Promise<{ filename: string; mimeType: string; bytes: Uint8Array }> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };
    const filename = typeof body.filename === 'string' && body.filename.trim() ? body.filename : defaultName;
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const rawB64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
    const cleanB64 = rawB64.includes(',') ? rawB64.split(',').pop() || '' : rawB64;
    if (!cleanB64) {
      return { filename, mimeType, bytes: new Uint8Array(0) };
    }
    const bin = atob(cleanB64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { filename, mimeType, bytes };
  }

  let filename = defaultName;
  const headerName = request.headers.get('x-file-name');
  if (headerName) {
    try {
      filename = decodeURIComponent(headerName);
    } catch {
      filename = headerName;
    }
  }
  const ab = await request.arrayBuffer();
  return { filename, mimeType: contentType, bytes: new Uint8Array(ab) };
}
