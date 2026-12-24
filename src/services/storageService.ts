import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../lib/firebase';
import { supabase, isBrowserSupabaseConfigured } from '../lib/supabase';

const metaEnv = (import.meta as any).env || {};
const SUPABASE_BUCKET = String(metaEnv.VITE_SUPABASE_STORAGE_BUCKET || 'craftolearn-uploads').trim();

export interface UploadProgressCallback {
  (progress: number): void;
}

export const storageService = {
  /**
   * Uploads an image/file to Supabase Storage (when configured) or Firebase Storage,
   * with a safe compressed Data URL fallback.
   */
  async uploadImage(file: File, folderPath: string = 'images'): Promise<string> {
    return storageService.uploadFile(file, folderPath);
  },

  async uploadFile(
    file: File,
    folderPath: string = 'products',
    onProgress?: UploadProgressCallback
  ): Promise<string> {
    try {
      if (onProgress) onProgress(20);
      const cleanFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const uniquePath = `${folderPath}/${Date.now()}_${cleanFileName}`;

      // 1. Prefer Supabase Storage when browser Supabase client is configured
      if (isBrowserSupabaseConfigured && supabase) {
        const { error: uploadErr } = await supabase.storage
          .from(SUPABASE_BUCKET)
          .upload(uniquePath, file, {
            contentType: file.type || 'image/jpeg',
            upsert: false,
          });
        if (!uploadErr) {
          const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(uniquePath);
          if (data?.publicUrl) {
            if (onProgress) onProgress(100);
            return data.publicUrl;
          }
        } else {
          console.warn('Supabase Storage upload unavailable, falling back:', uploadErr.message);
        }
      }

      // 2. Fallback to Firebase Storage if reachable within 4.5s
      const storagePromise = new Promise<string>((resolve, reject) => {
        try {
          const storageRef = ref(storage, uniquePath);
          const uploadTask = uploadBytesResumable(storageRef, file, {
            contentType: file.type || 'image/jpeg',
          });

          uploadTask.on(
            'state_changed',
            (snapshot) => {
              if (snapshot.totalBytes > 0) {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                if (onProgress) {
                  onProgress(Math.min(90, Math.max(20, Math.round(progress))));
                }
              }
            },
            (error) => reject(error),
            async () => {
              try {
                resolve(await getDownloadURL(uploadTask.snapshot.ref));
              } catch (err) {
                reject(err);
              }
            }
          );
        } catch (err) {
          reject(err);
        }
      });

      const timeoutPromise = new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timeout')), 4500)
      );

      const url = await Promise.race([storagePromise, timeoutPromise]).catch(async () => {
        if (onProgress) onProgress(60);
        return await storageService.convertFileToDataUrl(file);
      });

      if (onProgress) onProgress(100);
      return url;
    } catch (error) {
      console.warn('Fallback to local image compression:', error);
      if (onProgress) onProgress(100);
      return storageService.convertFileToDataUrl(file);
    }
  },

  /**
   * Compress file and convert to optimized base64 Data URL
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
   * Deletes a file from Supabase Storage or Firebase Storage.
   */
  async deleteFileByUrl(fileUrl: string): Promise<void> {
    try {
      if (!fileUrl.startsWith('http')) return;
      if (isBrowserSupabaseConfigured && supabase && fileUrl.includes(`/storage/v1/object/public/${SUPABASE_BUCKET}/`)) {
        const path = fileUrl.split(`/storage/v1/object/public/${SUPABASE_BUCKET}/`)[1];
        if (path) {
          await supabase.storage.from(SUPABASE_BUCKET).remove([decodeURIComponent(path)]);
          return;
        }
      }
      const fileRef = ref(storage, fileUrl);
      await deleteObject(fileRef);
    } catch (error) {
      console.warn('Could not delete storage file:', error);
    }
  },
};
