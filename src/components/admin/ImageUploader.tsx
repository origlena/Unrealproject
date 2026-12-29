import React, { useRef, useState } from 'react';
import { storageService } from '../../services/storageService';
import { UploadCloud, Loader2, X, Star, Link as LinkIcon, AlertCircle, ImagePlus } from 'lucide-react';

interface ImageUploaderProps {
  folder: 'products' | 'kits' | 'banners' | 'labs' | 'categories' | 'misc';
  images: string[];
  onChange: (nextImages: string[]) => void;
  multiple?: boolean;
  label?: string;
  helperText?: string;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  folder,
  images,
  onChange,
  multiple = true,
  label = 'Images',
  helperText = 'Drag & drop or tap to upload (auto-compressed WebP, max 5 MB each).',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlPaste, setShowUrlPaste] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setUploading(true);

    try {
      const files = multiple ? Array.from(fileList) : [fileList[0]];
      const uploadedUrls: string[] = [];

      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          throw new Error(`"${file.name}" is not a supported image.`);
        }
        const url = await storageService.uploadFile(file, folder);
        uploadedUrls.push(url);
      }

      if (multiple) {
        onChange([...images, ...uploadedUrls]);
      } else {
        onChange(uploadedUrls.slice(0, 1));
      }
    } catch (err: any) {
      setError(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleAddUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) {
      setError('Enter a valid https:// image URL or root-relative path.');
      return;
    }
    setError(null);
    if (multiple) {
      onChange([...images, clean]);
    } else {
      onChange([clean]);
    }
    setUrlInput('');
    setShowUrlPaste(false);
  };

  const handleRemove = (idx: number) => {
    const next = images.filter((_, i) => i !== idx);
    onChange(next);
  };

  const handleSetPrimary = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    const chosen = images[idx];
    const rest = images.filter((_, i) => i !== idx);
    onChange([chosen, ...rest]);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#0F172A]">{label}</label>
        <button
          type="button"
          onClick={() => setShowUrlPaste((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
        >
          <LinkIcon className="w-3 h-3" />
          <span>{showUrlPaste ? 'Hide URL input' : 'Paste Image URL'}</span>
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !uploading && inputRef.current?.click()}
        className={`relative border border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
          dragActive
            ? 'border-[#2563EB] bg-[#DBEAFE]/50'
            : 'border-[#CBD5E1] bg-[#F7F8FA] hover:border-[#2563EB]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={multiple}
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="flex flex-col items-center justify-center gap-1.5">
          {uploading ? (
            <>
              <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
              <span className="text-xs font-bold text-[#0F172A]">Compressing &amp; uploading…</span>
            </>
          ) : (
            <>
              <div className="w-9 h-9 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center text-[#2563EB]">
                {images.length > 0 ? <ImagePlus className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
              </div>
              <span className="text-xs font-bold text-[#0F172A]">
                Drop image{multiple ? 's' : ''} here or tap to browse
              </span>
              <span className="text-[11px] text-[#334155]">{helperText}</span>
            </>
          )}
        </div>
      </div>

      {/* Paste URL Fallback */}
      {showUrlPaste && (
        <div className="flex items-center gap-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.com/hardware.webp"
            className="flex-1 h-9 px-3 bg-white border border-[#E5E7EB] rounded-lg text-xs text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
          />
          <button
            type="button"
            onClick={handleAddUrl}
            className="h-9 px-3.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            Add
          </button>
        </div>
      )}

      {error && (
        <p className="text-xs font-medium text-[#DC2626] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {/* Previews */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="group relative aspect-square rounded-xl border border-[#E5E7EB] bg-white overflow-hidden"
            >
              <img
                src={url}
                alt={`Upload ${idx + 1}`}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              {idx === 0 && multiple && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[9px] font-bold uppercase tracking-wider">
                  Primary
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                {multiple && idx > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(idx)}
                    className="h-6 px-1.5 rounded bg-white/90 hover:bg-white text-[#0F172A] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Set as Primary"
                  >
                    <Star className="w-2.5 h-2.5 text-[#2563EB]" />
                    <span>Primary</span>
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => void handleRemove(idx)}
                  className="w-6 h-6 rounded bg-white/90 hover:bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center cursor-pointer"
                  title="Remove image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
