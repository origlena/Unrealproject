import { apiRequest } from '../lib/api';
import { supabase, isBrowserSupabaseConfigured } from '../lib/supabase';

const metaEnv = (import.meta as any).env || {};
export const CATALOG_MEDIA_BUCKET = String(
  metaEnv.VITE_SUPABASE_STORAGE_BUCKET || 'catalog-media'
).trim();
export const STUDENT_UPLOADS_BUCKET = String(
  metaEnv.VITE_SUPABASE_STUDENT_STORAGE_BUCKET || 'student-uploads'
).trim();

export const MAX_CATALOG_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_STUDENT_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface UploadProgressCallback {
  (progress: number): void;
}

export interface UploadCatalogResponse {
  ok: boolean;
  url: string;
  path: string;
  bucket: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unable to decode image file.'));
    };
    img.src = url;
  });
}

/**
 * Compresses images in the browser via HTML <canvas> (maxWidth 1200px, quality 0.82)
 * converting JPEG/PNG to WebP while preserving alpha transparency for PNG/WebP.
 */
async function compressImageForCatalog(
  file: File,
  maxWidth = 1200,
  quality = 0.82
): Promise<{ blob: Blob; contentType: string; fileName: string }> {
  const mime = (file.type || '').toLowerCase();
  const isImage = mime.startsWith('image/');
  if (!isImage) {
    throw new Error('Only image files (JPEG, PNG, WebP, AVIF) are supported.');
  }

  // Skip re-encoding tiny AVIF/WebP images (< 180 KB)
  if ((mime === 'image/webp' || mime === 'image/avif') && file.size < 180 * 1024) {
    return {
      blob: file,
      contentType: mime,
      fileName: file.name,
    };
  }

  try {
    const img = await loadImageFromFile(file);
    let { width, height } = img;
    if (width > maxWidth) {
      height = Math.round((height * maxWidth) / width);
      width = maxWidth;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, contentType: mime || 'image/jpeg', fileName: file.name };
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    );

    if (webpBlob && webpBlob.size > 0 && webpBlob.size < file.size * 1.15) {
      const base = file.name.replace(/\.[^/.]+$/, '') || 'image';
      return {
        blob: webpBlob,
        contentType: 'image/webp',
        fileName: `${base}.webp`,
      };
    }

    return {
      blob: file,
      contentType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      fileName: file.name,
    };
  } catch {
    return {
      blob: file,
      contentType: mime === 'image/jpg' ? 'image/jpeg' : mime || 'image/jpeg',
      fileName: file.name,
    };
  }
}

export const storageService = {
  /**
   * Admin catalog media upload (auto-compressed WebP -> server-assisted POST /api/admin/upload -> catalog-media).
   */
  async uploadImage(file: File, folderPath: string = 'products'): Promise<string> {
    return storageService.uploadFile(file, folderPath);
  },

  async uploadFile(
    file: File,
    folderPath: string = 'products',
    onProgress?: UploadProgressCallback
  ): Promise<string> {
    if (!file) throw new Error('No file selected.');
    if (!file.type.startsWith('image/')) {
      throw new Error('Only image files (JPEG, PNG, WebP, AVIF) are allowed.');
    }

    if (onProgress) onProgress(15);
    const compressed = await compressImageForCatalog(file, 1200, 0.82);

    if (compressed.blob.size > MAX_CATALOG_UPLOAD_BYTES) {
      throw new Error('Image exceeds the 5 MB limit even after compression. Please choose a smaller image.');
    }

    if (onProgress) onProgress(45);
    const dataUrl = await blobToBase64(compressed.blob);

    if (onProgress) onProgress(65);
    const res = await apiRequest<UploadCatalogResponse>('/api/admin/upload', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({
        fileBase64: dataUrl,
        fileName: compressed.fileName,
        contentType: compressed.contentType,
        folder: folderPath,
      }),
    });

    if (!res?.url) {
      throw new Error('Upload succeeded, but server returned no image URL.');
    }

    if (onProgress) onProgress(100);
    return res.url;
  },

  /**
   * Deletes an image from the public catalog-media bucket via server-assisted DELETE /api/admin/upload.
   */
  async deleteFileByUrl(fileUrl: string): Promise<void> {
    const raw = String(fileUrl || '').trim();
    if (!raw) return;
    if (!raw.includes(`/storage/v1/object/public/${CATALOG_MEDIA_BUCKET}/`)) return;

    await apiRequest('/api/admin/upload', {
      method: 'DELETE',
      authRequired: true,
      body: JSON.stringify({ url: raw }),
    });
  },

  /**
   * Private student upload scoped strictly to `{userId}/*` inside `student-uploads`.
   */
  async uploadStudentFile(userId: string, file: File, subfolder: string = 'submissions'): Promise<string> {
    if (!isBrowserSupabaseConfigured || !supabase) {
      throw new Error('Supabase Storage is not configured.');
    }
    const cleanUid = String(userId || '').trim();
    if (!cleanUid) throw new Error('User authentication is required to upload files.');
    if (file.size > MAX_STUDENT_UPLOAD_BYTES) {
      throw new Error('File exceeds the 10 MB limit.');
    }
    const safeSub = subfolder.replace(/[^a-z0-9_-]/gi, '') || 'submissions';
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectPath = `${cleanUid}/${safeSub}/${Date.now()}-${safeName}`;

    const { error } = await supabase.storage
      .from(STUDENT_UPLOADS_BUCKET)
      .upload(objectPath, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (error) {
      throw new Error(`Upload failed (${STUDENT_UPLOADS_BUCKET}): ${error.message}`);
    }
    return objectPath;
  },

  async getStudentSignedUrl(objectPath: string, expiresInSeconds = 3600): Promise<string | null> {
    if (!isBrowserSupabaseConfigured || !supabase || !objectPath) return null;
    const { data, error } = await supabase.storage
      .from(STUDENT_UPLOADS_BUCKET)
      .createSignedUrl(objectPath, expiresInSeconds);
    if (error) return null;
    return data?.signedUrl || null;
  },

  /**
   * Compress file and convert to optimized base64 Data URL for local previews.
   */
  async convertFileToDataUrl(file: File, maxWidth = 960, maxHeight = 960, quality = 0.72): Promise<string> {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|heic|heif|bmp|gif)$/i.test(file.name)) {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        if (!result) {
          resolve('');
          return;
        }

        const img = new Image();
        img.onload = () => {
          let { width, height } = img;

          if (width > maxWidth || height > maxHeight) {
            if (width / height > maxWidth / maxHeight) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/webp', quality));
          } else {
            resolve(result);
          }
        };

        img.onerror = () => resolve(result);
        img.src = result;
      };

      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  },
};
