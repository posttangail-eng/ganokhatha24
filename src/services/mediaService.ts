import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';

export const MEDIA_SCHEME = 'media://';
const VALID_MEDIA_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const STORAGE_PREFIX = 'gk_media_v1_';
const STORAGE_INDEX_KEY = 'gk_media_v1_index';
const MAX_LOCAL_CACHE_ITEMS = 18;
const MAX_MEDIA_DATA_URL_CHARS = 260_000;

const memoryCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | undefined>>();

export function isMediaReference(url?: string): boolean {
  return Boolean(url && url.trim().startsWith(MEDIA_SCHEME));
}

export function extractMediaId(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith(MEDIA_SCHEME)) return null;
  const id = trimmed.slice(MEDIA_SCHEME.length).trim();
  return VALID_MEDIA_ID_REGEX.test(id) ? id : null;
}

function readFromLocalStorage(mediaId: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const val = window.localStorage.getItem(`${STORAGE_PREFIX}${mediaId}`);
    if (val && val.startsWith('data:image/')) {
      return val;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return undefined;
}

function writeToLocalStorage(mediaId: string, dataUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const rawIdx = window.localStorage.getItem(STORAGE_INDEX_KEY);
    const index: string[] = rawIdx ? (JSON.parse(rawIdx) as string[]) : [];
    const deduped = index.filter((id) => id !== mediaId);
    deduped.push(mediaId);

    while (deduped.length > MAX_LOCAL_CACHE_ITEMS) {
      const oldest = deduped.shift();
      if (oldest) {
        window.localStorage.removeItem(`${STORAGE_PREFIX}${oldest}`);
      }
    }

    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${mediaId}`, dataUrl);
      window.localStorage.setItem(STORAGE_INDEX_KEY, JSON.stringify(deduped));
    } catch {
      const evictCount = Math.ceil(deduped.length / 2);
      for (let i = 0; i < evictCount; i += 1) {
        const dropped = deduped.shift();
        if (dropped && dropped !== mediaId) {
          window.localStorage.removeItem(`${STORAGE_PREFIX}${dropped}`);
        }
      }
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${mediaId}`, dataUrl);
        window.localStorage.setItem(STORAGE_INDEX_KEY, JSON.stringify(deduped));
      } catch {
        // Ignore if browser storage is full or disabled
      }
    }
  } catch {
    // Ignore private browsing / storage errors
  }
}

export function getCachedMediaUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (!isMediaReference(trimmed)) return trimmed;

  const mediaId = extractMediaId(trimmed);
  if (!mediaId) return undefined;

  const inMem = memoryCache.get(mediaId);
  if (inMem) return inMem;

  const inStorage = readFromLocalStorage(mediaId);
  if (inStorage) {
    memoryCache.set(mediaId, inStorage);
    return inStorage;
  }

  return undefined;
}

export async function resolveMediaUrl(
  rawUrl?: string
): Promise<string | undefined> {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (!isMediaReference(trimmed)) return trimmed;

  const mediaId = extractMediaId(trimmed);
  if (!mediaId) return undefined;

  const cached = getCachedMediaUrl(trimmed);
  if (cached) return cached;

  const existingReq = inFlightRequests.get(mediaId);
  if (existingReq) return existingReq;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'media', mediaId));
      if (!snap.exists()) return undefined;
      const data = snap.data() as { dataUrl?: unknown };
      if (
        typeof data.dataUrl === 'string' &&
        data.dataUrl.startsWith('data:image/')
      ) {
        memoryCache.set(mediaId, data.dataUrl);
        writeToLocalStorage(mediaId, data.dataUrl);
        return data.dataUrl;
      }
      return undefined;
    } catch {
      return undefined;
    } finally {
      inFlightRequests.delete(mediaId);
    }
  })();

  inFlightRequests.set(mediaId, promise);
  return promise;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ছবি প্রক্রিয়াকরণ করা যায়নি।'));
      }
    };
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.readAsDataURL(blob);
  });
}

interface DecodedImage {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}

async function decodeImageSource(source: File | Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(source);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below for Android gallery edge cases
    }
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('এই ফাইলটি বৈধ ছবি হিসেবে পড়া যায়নি।'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export async function compressToDataUrl(
  source: File | Blob,
  maxChars = MAX_MEDIA_DATA_URL_CHARS
): Promise<{ dataUrl: string; mimeType: AllowedImageMime }> {
  const rawType = (source.type || '').toLowerCase().trim();
  if (rawType && !rawType.startsWith('image/')) {
    throw new Error('শুধুমাত্র JPG, PNG, WebP অথবা GIF ছবি আপলোড করা যাবে।');
  }

  if (rawType === 'image/gif') {
    const rawGif = await readBlobAsDataUrl(source);
    if (
      rawGif.startsWith('data:image/gif;base64,') &&
      rawGif.length <= maxChars
    ) {
      return { dataUrl: rawGif, mimeType: 'image/gif' };
    }
  }

  const decoded = await decodeImageSource(source);
  try {
    const steps: Array<[number, number]> = [
      [1080, 0.8],
      [960, 0.72],
      [840, 0.64],
      [720, 0.56],
      [600, 0.48],
      [480, 0.4],
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ব্রাউজারে ছবি প্রসেস করা সম্ভব হয়নি।');
    }

    for (const [maxWidth, quality] of steps) {
      const scale = decoded.width > maxWidth ? maxWidth / decoded.width : 1;
      const targetW = Math.max(1, Math.round(decoded.width * scale));
      const targetH = Math.max(1, Math.round(decoded.height * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      decoded.draw(ctx, targetW, targetH);

      const webpUrl = canvas.toDataURL('image/webp', quality);
      if (
        webpUrl.startsWith('data:image/webp;base64,') &&
        webpUrl.length <= maxChars
      ) {
        return { dataUrl: webpUrl, mimeType: 'image/webp' };
      }

      const jpegUrl = canvas.toDataURL('image/jpeg', quality);
      if (
        jpegUrl.startsWith('data:image/jpeg;base64,') &&
        jpegUrl.length <= maxChars
      ) {
        return { dataUrl: jpegUrl, mimeType: 'image/jpeg' };
      }
    }

    const finalScale = decoded.width > 400 ? 400 / decoded.width : 1;
    canvas.width = Math.max(1, Math.round(decoded.width * finalScale));
    canvas.height = Math.max(1, Math.round(decoded.height * finalScale));
    decoded.draw(ctx, canvas.width, canvas.height);

    const fallbackWebp = canvas.toDataURL('image/webp', 0.36);
    if (
      fallbackWebp.startsWith('data:image/webp;base64,') &&
      fallbackWebp.length <= 340_000
    ) {
      return { dataUrl: fallbackWebp, mimeType: 'image/webp' };
    }

    const fallbackJpeg = canvas.toDataURL('image/jpeg', 0.36);
    if (
      fallbackJpeg.startsWith('data:image/jpeg;base64,') &&
      fallbackJpeg.length <= 340_000
    ) {
      return { dataUrl: fallbackJpeg, mimeType: 'image/jpeg' };
    }

    throw new Error(
      'ছবিটি অতিরিক্ত বড় হওয়ায় অপ্টিমাইজ করা যায়নি। অনুগ্রহ করে ছোট আকারের ছবি বেছে নিন।'
    );
  } finally {
    decoded.cleanup();
  }
}

export async function uploadMediaToFirestore(
  source: File | Blob,
  user: User
): Promise<string> {
  const { dataUrl, mimeType } = await compressToDataUrl(
    source,
    MAX_MEDIA_DATA_URL_CHARS
  );
  const mediaId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `media/${mediaId}`;

  try {
    await setDoc(doc(db, 'media', mediaId), {
      dataUrl,
      mimeType,
      authorUid: user.uid,
      createdAt: serverTimestamp(),
    });
    memoryCache.set(mediaId, dataUrl);
    writeToLocalStorage(mediaId, dataUrl);
    return `${MEDIA_SCHEME}${mediaId}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
