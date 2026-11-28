import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, AlertCircle } from 'lucide-react';
import { resolveAssetUrl } from '../../services/employeeService';
import { extractApiError } from '../../lib/profileValidation';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const SIZE_CLASSES = {
  sm: 'w-10 h-10 text-sm',
  md: 'w-14 h-14 text-lg',
  lg: 'w-20 h-20 text-2xl',
  xl: 'w-24 h-24 text-3xl',
};

const getInitials = (name) => {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
};

export function AvatarUpload({
  src,
  name,
  size = 'xl',
  editable = false,
  onUpload,
  className,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [brokenUrl, setBrokenUrl] = useState(null);

  const resolvedSavedUrl = resolveAssetUrl(src);
  const activeUrl = previewUrl || resolvedSavedUrl;
  const imageBroken = Boolean(activeUrl && brokenUrl === activeUrl);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleOpenPicker = () => {
    if (!editable || uploading) return;
    setError('');
    inputRef.current?.click();
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');

    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      setError('Please choose a JPG, PNG, or WEBP image.');
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    const nextPreview = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextPreview;
    });

    if (!onUpload) return;

    setUploading(true);
    setProgress(0);

    try {
      await onUpload(file, (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    } catch (err) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setError(extractApiError(err, 'Failed to upload profile photo.').message);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const showImage = Boolean(activeUrl && !imageBroken);

  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center gap-4', className)}>
      <div className="relative shrink-0 self-start sm:self-auto">
        <div
          onClick={editable ? handleOpenPicker : undefined}
          role={editable ? 'button' : undefined}
          tabIndex={editable ? 0 : undefined}
          aria-label={editable ? 'Upload profile photo' : undefined}
          onKeyDown={
            editable
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenPicker();
                  }
                }
              : undefined
          }
          title={editable ? 'Change profile photo' : name}
          className={cn(
            'relative rounded-full overflow-hidden border-2 border-white shadow-soft flex items-center justify-center font-bold bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 select-none',
            SIZE_CLASSES[size] || SIZE_CLASSES.xl,
            editable && 'cursor-pointer group focus:outline-none focus:ring-2 focus:ring-brand-500'
          )}
        >
          {showImage ? (
            <img
              src={activeUrl}
              alt={name || 'Profile avatar'}
              onError={() => setBrokenUrl(activeUrl)}
              className="h-full w-full object-cover object-center"
            />
          ) : (
            <span>{getInitials(name)}</span>
          )}

          {editable && (
            <div
              className={cn(
                'absolute inset-0 bg-surface-900/50 text-white flex flex-col items-center justify-center transition-opacity',
                uploading ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              )}
            >
              {uploading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  {progress > 0 && (
                    <span className="text-[10px] font-semibold mt-0.5">{progress}%</span>
                  )}
                </>
              ) : (
                <Camera size={18} />
              )}
            </div>
          )}
        </div>

        {editable && (
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose profile photo file"
            onChange={handleFileChange}
            className="hidden"
          />
        )}
      </div>

      {editable && !compact && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenPicker}
              disabled={uploading}
              className="gap-1.5 bg-white"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              {uploading ? `Uploading ${progress}%` : src ? 'Change Photo' : 'Upload Photo'}
            </Button>
          </div>
          <p className="text-xs text-surface-500 max-w-md leading-relaxed">
            Crop-free fit: upload any photo (square ~400×400 px works best) — it centers cleanly in the circular frame. JPG, PNG or WEBP, max 5 MB.
          </p>
          {error && (
            <p className="text-xs text-red-600 flex items-center gap-1 font-medium">
              <AlertCircle size={13} className="shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>
      )}

      {editable && compact && error && (
        <p className="text-xs text-red-600 flex items-center gap-1 font-medium">
          <AlertCircle size={13} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
