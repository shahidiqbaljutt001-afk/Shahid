import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export type R2BucketTarget = 'rooms' | 'gifts';

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

function normalizeR2Endpoint(rawEndpoint: string, rawAccountId: string): string {
  const tryParseOrigin = (candidate: string): string => {
    if (!candidate || /\s|[<>]/.test(candidate)) return '';
    const withProto = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const parsed = new URL(withProto);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
      return parsed.origin;
    } catch {
      return '';
    }
  };

  if (rawEndpoint) {
    const normalized = tryParseOrigin(rawEndpoint);
    if (normalized) return normalized;
  }

  if (rawAccountId) {
    if (/r2\.cloudflarestorage\.com/i.test(rawAccountId) || /^https?:\/\//i.test(rawAccountId)) {
      const normalized = tryParseOrigin(rawAccountId);
      if (normalized) return normalized;
    }
    const idOnly = rawAccountId.replace(/^\/+|\/+$/g, '');
    if (/^[a-zA-Z0-9_-]{8,}$/.test(idOnly)) {
      return tryParseOrigin(`https://${idOnly}.r2.cloudflarestorage.com`);
    }
  }

  return '';
}

function normalizePublicBaseUrl(raw: string): string {
  if (!raw || /\s|[<>]/.test(raw)) return '';
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

let cachedClient: S3Client | null = null;
let cachedSignature = '';

function getR2Config() {
  const accountId = cleanEnvValue(process.env.CF_ACCOUNT_ID);
  const endpoint = normalizeR2Endpoint(cleanEnvValue(process.env.R2_ENDPOINT), accountId);
  const accessKeyId = cleanEnvValue(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnvValue(process.env.R2_SECRET_ACCESS_KEY);
  const roomsBucket = cleanEnvValue(process.env.R2_ROOMS_BUCKET) || 'royal-jutt-rooms';
  const giftsBucket =
    cleanEnvValue(process.env.R2_GIFTS_BUCKET) ||
    cleanEnvValue(process.env.R2_BUCKET_NAME) ||
    'royal-jutt-gifts';
  const roomsPublicUrl = normalizePublicBaseUrl(cleanEnvValue(process.env.R2_ROOMS_PUBLIC_URL));
  const giftsPublicUrl = normalizePublicBaseUrl(
    cleanEnvValue(process.env.R2_GIFTS_PUBLIC_URL) || cleanEnvValue(process.env.R2_PUBLIC_URL)
  );

  return {
    endpoint,
    accessKeyId,
    secretAccessKey,
    roomsBucket,
    giftsBucket,
    roomsPublicUrl,
    giftsPublicUrl,
  };
}

function getS3Client(): S3Client | null {
  const cfg = getR2Config();
  if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey) {
    return null;
  }
  const sig = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.secretAccessKey}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }
  try {
    cachedClient = new S3Client({
      region: 'auto',
      endpoint: cfg.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedSignature = sig;
    return cachedClient;
  } catch {
    cachedClient = null;
    cachedSignature = '';
    return null;
  }
}

export function resolveR2BucketName(target: R2BucketTarget): string {
  const cfg = getR2Config();
  return target === 'rooms' ? cfg.roomsBucket : cfg.giftsBucket;
}

export function isR2Configured(): boolean {
  return Boolean(getS3Client());
}

export async function uploadBufferToR2(
  buffer: Buffer,
  filename: string,
  contentType: string,
  target: R2BucketTarget = 'gifts',
  folder?: string
): Promise<{ key: string; url: string }> {
  const client = getS3Client();
  if (!client) {
    throw new Error('Cloudflare R2 credentials are not configured in environment variables.');
  }
  const cfg = getR2Config();
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const cleanFolder = (folder || target).replace(/^\/+|\/+$/g, '');
  const key = `${cleanFolder}/${Date.now()}_${cleanName}`;
  const bucket = target === 'rooms' ? cfg.roomsBucket : cfg.giftsBucket;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );

  const publicBase = target === 'rooms' ? cfg.roomsPublicUrl : cfg.giftsPublicUrl;
  const url = publicBase ? `${publicBase}/${key}` : `/api/r2/${target}/${key}`;

  return { key, url };
}

export async function getObjectFromR2(
  key: string,
  target: R2BucketTarget
): Promise<{ body: Buffer; contentType: string } | null> {
  const client = getS3Client();
  if (!client) return null;
  const cleanKey = key.replace(/^\/+/, '');
  if (!cleanKey || cleanKey.includes('..')) return null;

  try {
    const resp = await client.send(
      new GetObjectCommand({
        Bucket: resolveR2BucketName(target),
        Key: cleanKey,
      })
    );
    if (!resp.Body) return null;
    const bytes = await resp.Body.transformToByteArray();
    return {
      body: Buffer.from(bytes),
      contentType: resp.ContentType || 'application/octet-stream',
    };
  } catch {
    return null;
  }
}
