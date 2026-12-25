export type CropRotationDeg = 0 | 90 | 180 | 270;

export interface CropTransform {
  zoom: number;
  /** Horizontal pan offset in range [-100, 100] (percentage of available pan headroom). */
  offsetX: number;
  /** Vertical pan offset in range [-100, 100] (percentage of available pan headroom). */
  offsetY: number;
  rotationDeg: CropRotationDeg;
}

export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;
export const MAX_AVATAR_DATA_URL_LENGTH = 28500;

export const DEFAULT_CROP_TRANSFORM: CropTransform = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
};

function normalizeRotation(deg: number): CropRotationDeg {
  const normalized = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function clampCropTransform(input: Partial<CropTransform>): CropTransform {
  const rawZoom = typeof input.zoom === 'number' && Number.isFinite(input.zoom) ? input.zoom : 1;
  const zoom = Math.min(MAX_CROP_ZOOM, Math.max(MIN_CROP_ZOOM, Number(rawZoom.toFixed(3))));

  const rawX =
    typeof input.offsetX === 'number' && Number.isFinite(input.offsetX) ? input.offsetX : 0;
  const rawY =
    typeof input.offsetY === 'number' && Number.isFinite(input.offsetY) ? input.offsetY : 0;

  const offsetX = Math.min(100, Math.max(-100, Math.round(rawX)));
  const offsetY = Math.min(100, Math.max(-100, Math.round(rawY)));
  const rotationDeg = normalizeRotation(input.rotationDeg ?? 0);

  return { zoom, offsetX, offsetY, rotationDeg };
}

export function rotateCrop90(current: CropTransform): CropTransform {
  const nextDeg = normalizeRotation(current.rotationDeg + 90);
  return clampCropTransform({
    ...current,
    rotationDeg: nextDeg,
  });
}

export interface CropCanvasGeometry {
  /** Base cover-fit width before zoom (in output canvas pixels). */
  baseDrawW: number;
  /** Base cover-fit height before zoom (in output canvas pixels). */
  baseDrawH: number;
  /** Final drawn width after zoom (in output canvas pixels). */
  drawW: number;
  /** Final drawn height after zoom (in output canvas pixels). */
  drawH: number;
  /** Maximum horizontal translation from center (in output canvas pixels). */
  maxPanX: number;
  /** Maximum vertical translation from center (in output canvas pixels). */
  maxPanY: number;
  /** Final X translation from canvas center (in output canvas pixels). */
  translateX: number;
  /** Final Y translation from canvas center (in output canvas pixels). */
  translateY: number;
  /** Effective rotated source width & height. */
  effectiveSourceW: number;
  effectiveSourceH: number;
}

/**
 * Pure deterministic crop geometry calculation shared by live preview rendering and canvas export.
 * Guarantees that the cropped image always completely fills the square output viewport (object-cover)
 * with smooth zoom & pan bounds so white/empty borders never leak into the avatar.
 */
export function computeCropCanvasGeometry(
  sourceWidth: number,
  sourceHeight: number,
  viewportSize: number,
  transform: CropTransform
): CropCanvasGeometry {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const safeViewport = Math.max(1, viewportSize);
  const clamped = clampCropTransform(transform);

  const isQuarterTurn = clamped.rotationDeg === 90 || clamped.rotationDeg === 270;
  const effectiveSourceW = isQuarterTurn ? safeH : safeW;
  const effectiveSourceH = isQuarterTurn ? safeW : safeH;

  // Cover scale: fills viewport on both axes at zoom = 1
  const coverScale = Math.max(safeViewport / effectiveSourceW, safeViewport / effectiveSourceH);
  const baseDrawW = effectiveSourceW * coverScale;
  const baseDrawH = effectiveSourceH * coverScale;

  const drawW = baseDrawW * clamped.zoom;
  const drawH = baseDrawH * clamped.zoom;

  // Pan headroom along each axis; allow slight gentle headroom even on square images when zoomed
  const maxPanX = Math.max(0, (drawW - safeViewport) / 2);
  const maxPanY = Math.max(0, (drawH - safeViewport) / 2);

  const translateX = (clamped.offsetX / 100) * maxPanX;
  const translateY = (clamped.offsetY / 100) * maxPanY;

  return {
    baseDrawW,
    baseDrawH,
    drawW,
    drawH,
    maxPanX,
    maxPanY,
    translateX,
    translateY,
    effectiveSourceW,
    effectiveSourceH,
  };
}

/**
 * Converts a File into a Data URL for editing inside PhotoCropModal.
 */
export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!result.startsWith('data:image/')) {
        reject(new Error('Selected file is not a valid image.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for cropping.'));
    img.src = src;
  });
}

/**
 * Renders the transformed, cropped square JPEG Data URL on an HTML5 canvas,
 * automatically adapting quality/resolution so it always stays under Firestore's 30KB avatar limit.
 */
export async function renderCroppedPhotoDataUrl(
  imageSrc: string,
  transform: CropTransform,
  preferredOutputSize = 200
): Promise<string> {
  const img = await loadImageElement(imageSrc);
  const clamped = clampCropTransform(transform);
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;

  const drawAtSize = (outputSize: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering is unavailable in this browser.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outputSize, outputSize);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const geom = computeCropCanvasGeometry(natW, natH, outputSize, clamped);

    ctx.save();
    ctx.translate(outputSize / 2 + geom.translateX, outputSize / 2 + geom.translateY);
    ctx.rotate((clamped.rotationDeg * Math.PI) / 180);

    const isQuarterTurn = clamped.rotationDeg === 90 || clamped.rotationDeg === 270;
    const unrotatedW = isQuarterTurn ? geom.drawH : geom.drawW;
    const unrotatedH = isQuarterTurn ? geom.drawW : geom.drawH;

    ctx.drawImage(img, -unrotatedW / 2, -unrotatedH / 2, unrotatedW, unrotatedH);
    ctx.restore();

    return canvas;
  };

  const sizeCandidates = [preferredOutputSize, 176, 150, 128];
  const qualityCandidates = [0.88, 0.8, 0.72, 0.62, 0.52];

  for (const size of sizeCandidates) {
    const canvas = drawAtSize(size);
    for (const quality of qualityCandidates) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_AVATAR_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  return drawAtSize(120).toDataURL('image/jpeg', 0.48);
}
