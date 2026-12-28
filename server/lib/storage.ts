import crypto from 'node:crypto';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export const CATALOG_MEDIA_BUCKET = String(
  process.env.SUPABASE_STORAGE_BUCKET || 'catalog-media'
).trim();

export const STUDENT_UPLOADS_BUCKET = String(
  process.env.SUPABASE_STUDENT_STORAGE_BUCKET || 'student-uploads'
).trim();

export const MAX_CATALOG_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export const ALLOWED_UPLOAD_FOLDERS = new Set([
  'products',
  'kits',
  'banners',
  'labs',
  'diagrams',
  'categories',
  'signatures',
  'misc',
]);

export function sanitizeUploadFolder(raw?: unknown): string {
  const cleaned = String(raw || 'products')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return ALLOWED_UPLOAD_FOLDERS.has(cleaned) ? cleaned : 'misc';
}

export function validateImageUploadInput(params: {
  contentType?: unknown;
  bufferLength: number;
  fileName?: unknown;
}): { ok: true; mimeType: string; ext: string } | { ok: false; error: string } {
  const rawMime = String(params.contentType || '').trim().toLowerCase().split(';')[0].trim();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = ALLOWED_IMAGE_MIME_TYPES[normalizedMime];

  if (!ext) {
    return {
      ok: false,
      error: 'Only image files (JPEG, PNG, WebP, AVIF) are allowed.',
    };
  }
  if (!Number.isFinite(params.bufferLength) || params.bufferLength <= 0) {
    return {
      ok: false,
      error: 'Image file is empty.',
    };
  }
  if (params.bufferLength > MAX_CATALOG_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Image file exceeds the 5 MB upload limit.',
    };
  }
  return { ok: true, mimeType: normalizedMime, ext };
}

export function buildCatalogObjectPath(folder: string, fileName: string, ext: string): string {
  const safeFolder = sanitizeUploadFolder(folder);
  const baseName = String(fileName || 'image')
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'image';
  const suffix = crypto.randomBytes(4).toString('hex');
  return `${safeFolder}/${Date.now()}-${suffix}-${baseName}.${ext}`;
}

export function extractCatalogObjectPath(urlOrPath: string): string | null {
  const raw = String(urlOrPath || '').trim();
  if (!raw) return null;

  const marker = `/storage/v1/object/public/${CATALOG_MEDIA_BUCKET}/`;
  if (raw.includes(marker)) {
    const part = raw.split(marker)[1]?.split('?')[0];
    if (!part) return null;
    const decoded = decodeURIComponent(part).replace(/^\/+/, '');
    if (!decoded || decoded.includes('..') || decoded.includes('\\')) return null;
    return decoded;
  }

  // Raw relative storage path
  if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
    const cleaned = raw.replace(/^\/+/, '').split('?')[0];
    if (!cleaned || cleaned.includes('..') || cleaned.includes('\\')) return null;
    return cleaned;
  }

  return null;
}

export async function uploadCatalogMediaBuffer(params: {
  buffer: Buffer;
  fileName: string;
  contentType: string;
  folder?: string;
}): Promise<{ url: string; path: string; bucket: string }> {
  const check = validateImageUploadInput({
    contentType: params.contentType,
    bufferLength: params.buffer.length,
    fileName: params.fileName,
  });
  if (check.ok === false) {
    throw Object.assign(new Error(check.error), { status: 400 });
  }

  const supabase = requireSupabaseAdmin();
  const objectPath = buildCatalogObjectPath(params.folder || 'products', params.fileName, check.ext);

  const { error } = await supabase.storage
    .from(CATALOG_MEDIA_BUCKET)
    .upload(objectPath, params.buffer, {
      contentType: check.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    throw Object.assign(new Error(`Storage upload failed (${CATALOG_MEDIA_BUCKET}): ${error.message}`), {
      status: 500,
    });
  }

  const { data } = supabase.storage.from(CATALOG_MEDIA_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    throw Object.assign(new Error('Failed to generate public URL for uploaded image.'), { status: 500 });
  }

  return {
    url: data.publicUrl,
    path: objectPath,
    bucket: CATALOG_MEDIA_BUCKET,
  };
}

export async function deleteCatalogMediaObject(urlOrPath: string): Promise<{ deleted: boolean; path: string | null }> {
  const objectPath = extractCatalogObjectPath(urlOrPath);
  if (!objectPath) {
    return { deleted: false, path: null };
  }
  const supabase = requireSupabaseAdmin();
  const { error } = await supabase.storage.from(CATALOG_MEDIA_BUCKET).remove([objectPath]);
  if (error) {
    throw Object.assign(new Error(`Failed to delete image from ${CATALOG_MEDIA_BUCKET}: ${error.message}`), {
      status: 500,
    });
  }
  return { deleted: true, path: objectPath };
}
