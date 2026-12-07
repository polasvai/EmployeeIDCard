import React, { useState, useCallback, useEffect, useRef } from 'react';
import Cropper from 'react-easy-crop';
import { getCroppedImg } from '../../utils/imageProcessor';
import { X, ZoomIn, Check, RotateCw, Upload, ImagePlus } from 'lucide-react';
import { uploadPortraitPhoto, getActiveStorageProvider } from '../../services/storageService';

export default function PhotoCropModal({
  isOpen,
  onClose,
  imageSrc,
  record,
  orgId,
  onPhotoSaved,
}) {
  const [localImageSrc, setLocalImageSrc] = useState(imageSrc || '');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setLocalImageSrc(imageSrc || '');
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setRotation(0);
      setCroppedAreaPixels(null);
      setError(null);
    }
  }, [isOpen, imageSrc]);

  const onCropComplete = useCallback((croppedArea, croppedPixels) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  if (!isOpen) return null;

  const loadSelectedFile = (file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setLocalImageSrc(ev.target.result);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);
        setCroppedAreaPixels(null);
        setError(null);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      loadSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      loadSelectedFile(file);
    }
  };

  const handleSave = async () => {
    if (!localImageSrc || !croppedAreaPixels) {
      setError('Please upload or select an image first.');
      return;
    }
    try {
      setSaving(true);
      setError(null);

      // Crop and compress client-side strictly to 300x360 JPEG under 40 KB
      const { blob, dataUrl, sizeKb } = await getCroppedImg(
        localImageSrc,
        croppedAreaPixels,
        300,
        360,
        0.85
      );

      // Upload to Cloudflare R2 / Firebase Storage / Local Fallback
      const uploadResult = await uploadPortraitPhoto({
        blob,
        dataUrl,
        recordId: record?.id || `rec-${Date.now()}`,
        orgId: orgId || 'default-org',
      });

      onPhotoSaved(uploadResult.url, sizeKb);
      onClose();
    } catch (err) {
      console.error('Failed to crop or upload image:', err);
      setError(err.message || 'Failed to process cropped photo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-100 text-sm">Set &amp; Crop Portrait Photo</h3>
            <p className="text-xs text-slate-400 truncate">
              For {record?.fullName || 'Record'} • Storage: <span className="text-indigo-400 font-medium">{getActiveStorageProvider()}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-medium transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{localImageSrc ? 'Upload New' : 'Upload Photo'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cropper Container or Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative w-full h-80 bg-black flex items-center justify-center ${
            isDragging ? 'ring-2 ring-inset ring-indigo-500 bg-slate-900' : ''
          }`}
        >
          {localImageSrc ? (
            <Cropper
              image={localImageSrc}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              aspect={250 / 320} // Portrait card photo aspect ratio
              onCropChange={setCrop}
              onCropComplete={onCropComplete}
              onZoomChange={setZoom}
            />
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2.5 p-8 rounded-2xl border-2 border-dashed border-slate-700 hover:border-indigo-500 bg-slate-900/60 hover:bg-slate-900 text-slate-300 transition-all cursor-pointer max-w-xs text-center"
            >
              <div className="w-12 h-12 rounded-full bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <ImagePlus className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-100">Upload Portrait Photo</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click to choose an image or drag &amp; drop here (PNG, JPG, WEBP)
                </p>
              </div>
            </button>
          )}
        </div>

        {/* Controls */}
        <div className="p-4 space-y-3 bg-slate-900/90 text-xs">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300">
              {error}
            </div>
          )}

          {localImageSrc && (
            <div className="flex items-center gap-3">
              <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
              <span className="font-mono text-slate-400 text-[11px] w-8">
                {zoom.toFixed(1)}x
              </span>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 ml-2"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 font-medium disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{localImageSrc ? 'Choose File' : 'Select Photo'}</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !localImageSrc}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-lg shadow-indigo-600/30 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Uploading...' : 'Save & Attach Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
