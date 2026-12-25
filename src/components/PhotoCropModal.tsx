import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Crop,
  Move,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  clampCropTransform,
  computeCropCanvasGeometry,
  CropTransform,
  DEFAULT_CROP_TRANSFORM,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  renderCroppedPhotoDataUrl,
  rotateCrop90,
} from '../utils/imageCrop';

export interface PhotoCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  title?: string;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

const PREVIEW_SIZE = 280;

export const PhotoCropModal: React.FC<PhotoCropModalProps> = ({
  isOpen,
  imageSrc,
  title = 'Crop & Adjust Profile Picture',
  onCancel,
  onApply,
}) => {
  const [transform, setTransform] = useState<CropTransform>(DEFAULT_CROP_TRANSFORM);
  const [guideShape, setGuideShape] = useState<'circle' | 'portrait'>('circle');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [imageReady, setImageReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
  });

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setTransform(DEFAULT_CROP_TRANSFORM);
    setErrorMsg(null);
    setImageReady(false);
    loadedImgRef.current = null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImgRef.current = img;
      setNaturalSize({
        w: img.naturalWidth || img.width || 1,
        h: img.naturalHeight || img.height || 1,
      });
      setImageReady(true);
    };
    img.onerror = () => {
      setErrorMsg('Unable to load image for cropping. Please upload a JPG or PNG image.');
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, applying, onCancel]);

  // Paint live interactive crop preview onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImgRef.current;
    if (!isOpen || !canvas || !img || !imageReady) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = PREVIEW_SIZE * dpr;
    canvas.height = PREVIEW_SIZE * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0B1F4B';
    ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const geom = computeCropCanvasGeometry(naturalSize.w, naturalSize.h, PREVIEW_SIZE, transform);
    ctx.translate(PREVIEW_SIZE / 2 + geom.translateX, PREVIEW_SIZE / 2 + geom.translateY);
    ctx.rotate((transform.rotationDeg * Math.PI) / 180);

    const isQuarterTurn = transform.rotationDeg === 90 || transform.rotationDeg === 270;
    const unrotatedW = isQuarterTurn ? geom.drawH : geom.drawW;
    const unrotatedH = isQuarterTurn ? geom.drawW : geom.drawH;

    ctx.drawImage(img, -unrotatedW / 2, -unrotatedH / 2, unrotatedW, unrotatedH);
    ctx.restore();
  }, [isOpen, imageReady, naturalSize, transform]);

  if (!isOpen || !imageSrc) return null;

  const currentGeom = computeCropCanvasGeometry(
    naturalSize.w,
    naturalSize.h,
    PREVIEW_SIZE,
    transform
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: transform.offsetX,
      startOffsetY: transform.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;

    const geom = computeCropCanvasGeometry(naturalSize.w, naturalSize.h, PREVIEW_SIZE, transform);
    const nextOffsetX =
      geom.maxPanX > 0.5
        ? dragStateRef.current.startOffsetX + (dx / geom.maxPanX) * 100
        : dragStateRef.current.startOffsetX;
    const nextOffsetY =
      geom.maxPanY > 0.5
        ? dragStateRef.current.startOffsetY + (dy / geom.maxPanY) * 100
        : dragStateRef.current.startOffsetY;

    setTransform((prev) =>
      clampCropTransform({
        ...prev,
        offsetX: nextOffsetX,
        offsetY: nextOffsetY,
      })
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active && dragStateRef.current.pointerId === e.pointerId) {
      dragStateRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }
  };

  const handleApplyCrop = async () => {
    setErrorMsg(null);
    setApplying(true);
    try {
      const croppedUrl = await renderCroppedPhotoDataUrl(imageSrc, transform, 200);
      onApply(croppedUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to crop image.');
    } finally {
      setApplying(false);
    }
  };

  const zoomPercent = Math.round(transform.zoom * 100);

  const modalContent = (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-crop-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !applying) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#0B1F4B] text-white border-b-2 border-amber-500 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                Profile &amp; I-Card Photo Studio
              </div>
              <h2
                id="photo-crop-modal-title"
                className="text-sm font-display font-bold truncate"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            aria-label="Cancel photo cropping"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Frame Guide Selector */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Drag photo or use sliders below to center face</span>
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-[#0F172A] p-0.5 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setGuideShape('circle')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  guideShape === 'circle'
                    ? 'bg-[#0B1F4B] text-amber-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Circle Avatar
              </button>
              <button
                type="button"
                onClick={() => setGuideShape('portrait')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  guideShape === 'portrait'
                    ? 'bg-[#0B1F4B] text-amber-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                I-Card Frame
              </button>
            </div>
          </div>

          {/* Interactive Drag Viewport */}
          <div className="flex justify-center">
            <div
              data-testid="photo-crop-viewport"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
              className="relative rounded-xl overflow-hidden border-2 border-[#0B1F4B] dark:border-amber-500/60 shadow-inner bg-[#0B1F4B] select-none touch-none cursor-grab active:cursor-grabbing"
            >
              <canvas
                ref={canvasRef}
                data-testid="photo-crop-canvas"
                className="w-full h-full block"
              />

              {/* Crisp Frame Guide Overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                {guideShape === 'circle' ? (
                  <div className="w-[244px] h-[244px] rounded-full border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(11,31,75,0.48)]" />
                ) : (
                  <div className="w-[224px] h-[248px] rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(11,31,75,0.48)]" />
                )}
              </div>

              {!imageReady && !errorMsg && (
                <div className="absolute inset-0 bg-[#0B1F4B]/80 flex items-center justify-center text-xs font-mono text-amber-300">
                  Loading image...
                </div>
              )}
            </div>
          </div>

          {/* Precision Controls: Zoom + Horizontal + Vertical + Rotate + Reset */}
          <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
            {/* Zoom Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="photo-crop-zoom"
                  className="font-semibold text-slate-700 dark:text-slate-200"
                >
                  Zoom
                </label>
                <span className="font-mono text-[11px] font-bold text-[#0B1F4B] dark:text-amber-400">
                  {zoomPercent}%
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() =>
                    setTransform((prev) =>
                      clampCropTransform({ ...prev, zoom: prev.zoom - 0.15 })
                    )
                  }
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <input
                  id="photo-crop-zoom"
                  type="range"
                  min={MIN_CROP_ZOOM}
                  max={MAX_CROP_ZOOM}
                  step={0.05}
                  value={transform.zoom}
                  onChange={(e) =>
                    setTransform((prev) =>
                      clampCropTransform({ ...prev, zoom: parseFloat(e.target.value) })
                    )
                  }
                  className="flex-1 accent-amber-500 cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() =>
                    setTransform((prev) =>
                      clampCropTransform({ ...prev, zoom: prev.zoom + 0.15 })
                    )
                  }
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Horizontal & Vertical Position Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="photo-crop-pan-x"
                    className="font-medium text-slate-600 dark:text-slate-300"
                  >
                    Horizontal Position
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {transform.offsetX}%
                  </span>
                </div>
                <input
                  id="photo-crop-pan-x"
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  disabled={currentGeom.maxPanX < 0.5}
                  value={transform.offsetX}
                  onChange={(e) =>
                    setTransform((prev) =>
                      clampCropTransform({ ...prev, offsetX: Number(e.target.value) })
                    )
                  }
                  className="w-full accent-amber-500 disabled:opacity-40 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="photo-crop-pan-y"
                    className="font-medium text-slate-600 dark:text-slate-300"
                  >
                    Vertical Position
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {transform.offsetY}%
                  </span>
                </div>
                <input
                  id="photo-crop-pan-y"
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  disabled={currentGeom.maxPanY < 0.5}
                  value={transform.offsetY}
                  onChange={(e) =>
                    setTransform((prev) =>
                      clampCropTransform({ ...prev, offsetY: Number(e.target.value) })
                    )
                  }
                  className="w-full accent-amber-500 disabled:opacity-40 cursor-pointer"
                />
              </div>
            </div>

            {/* Quick Rotate & Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTransform((prev) => rotateCrop90(prev))}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Rotate 90° ({transform.rotationDeg}°)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransform(DEFAULT_CROP_TRANSFORM)}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
              {currentGeom.maxPanX < 0.5 && currentGeom.maxPanY < 0.5 && (
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  Zoom in slightly to reposition
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={applying}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCrop}
              disabled={!imageReady || applying}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{applying ? 'Applying Crop...' : 'Apply Cropped Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
