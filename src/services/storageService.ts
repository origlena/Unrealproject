import { supabase, isBrowserSupabaseConfigured } from '../lib/supabase';

const metaEnv = (import.meta as any).env || {};
const SUPABASE_BUCKET = String(metaEnv.VITE_SUPABASE_STORAGE_BUCKET || 'craftolearn-uploads').trim();

export interface UploadProgressCallback {
  (progress: number): void;
}

export const storageService = {
  /**
   * Uploads an image/file strictly to Supabase Storage.
   */
  async uploadImage(file: File, folderPath: string = 'images'): Promise<string> {
    return storageService.uploadFile(file, folderPath);
  },

  async uploadFile(
    file: File,
    folderPath: string = 'products',
    onProgress?: UploadProgressCallback
  ): Promise<string> {
    if (!isBrowserSupabaseConfigured || !supabase) {
      throw new Error(
        'Supabase Storage is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your environment.'
      );
    }

    if (onProgress) onProgress(20);
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const uniquePath = `${folderPath}/${Date.now()}_${cleanFileName}`;

    const { error: uploadErr } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(uniquePath, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Upload failed (${SUPABASE_BUCKET}): ${uploadErr.message}`);
    }

    if (onProgress) onProgress(85);
    const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(uniquePath);
    if (!data?.publicUrl) {
      throw new Error('File uploaded, but failed to resolve its public URL from Supabase Storage.');
    }

    if (onProgress) onProgress(100);
    return data.publicUrl;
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
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', quality));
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

  /**
   * Deletes a file from Supabase Storage by its public URL.
   */
  async deleteFileByUrl(fileUrl: string): Promise<void> {
    if (!fileUrl.startsWith('http')) return;
    if (!isBrowserSupabaseConfigured || !supabase) return;

    const marker = `/storage/v1/object/public/${SUPABASE_BUCKET}/`;
    if (!fileUrl.includes(marker)) return;

    const path = fileUrl.split(marker)[1];
    if (!path) return;

    const { error } = await supabase.storage.from(SUPABASE_BUCKET).remove([decodeURIComponent(path)]);
    if (error) {
      throw new Error(`Could not delete storage file: ${error.message}`);
    }
  },
};
