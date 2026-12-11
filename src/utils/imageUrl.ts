export function extractGoogleDriveFileId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const fileMatch =
    /^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (fileMatch?.[1]) return fileMatch[1];

  const openOrThumbMatch =
    /^https?:\/\/drive\.(?:google|usercontent\.google)\.com\/(?:open|uc|thumbnail|download)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i.exec(
      trimmed
    );
  if (openOrThumbMatch?.[1]) return openOrThumbMatch[1];

  const lh3Match =
    /^https?:\/\/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (lh3Match?.[1]) return lh3Match[1];

  return null;
}

export function getNewsImageCandidates(rawUrl?: string): string[] {
  if (!rawUrl) return [];
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('media://')) {
    return [trimmed];
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return [
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600`,
      `https://lh3.googleusercontent.com/d/${driveId}=w1600`,
      `https://drive.google.com/uc?export=view&id=${driveId}`,
    ];
  }

  // Convert Dropbox share URLs to raw image stream
  if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      u.searchParams.delete('dl');
      u.searchParams.set('raw', '1');
      return [u.toString()];
    } catch {
      return [trimmed];
    }
  }

  return [trimmed];
}

export function normalizeNewsImageUrl(rawUrl?: string): string | undefined {
  const candidates = getNewsImageCandidates(rawUrl);
  return candidates[0];
}

export function detectImageUrlIssue(
  rawUrl?: string,
  currentHostname?: string
): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('media://')) {
    return null;
  }

  if (
    trimmed.startsWith('/uploads/') &&
    currentHostname &&
    (currentHostname.endsWith('.vercel.app') ||
      currentHostname.endsWith('.netlify.app'))
  ) {
    return 'এই ছবিটি (/uploads/...) আগের সার্ভারের লোকাল ফোল্ডারে সংরক্ষিত ছিল, যা Vercel সাইটে পাওয়া যাবে না। অনুগ্রহ করে "ছবি আপলোড করুন" দিয়ে সরাসরি ছবি দিন বা নিচের আর্কাইভ থেকে ছবি নিন।';
  }

  if (/^https?:\/\/(?:www\.)?ibb\.co\/[a-zA-Z0-9]+/i.test(trimmed)) {
    return 'আপনি ImgBB-এর পেজ লিংক (ibb.co) দিয়েছেন। পেজ খুলে ছবিতে চেপে ধরে "Direct link" (https://i.ibb.co/...) কপি করে এখানে দিন।';
  }

  if (/^https?:\/\/(?:www\.)?postimg\.cc\/[a-zA-Z0-9]+/i.test(trimmed)) {
    return 'আপনি Postimages-এর পেজ লিংক দিয়েছেন। সেখান থেকে "Direct link" (https://i.postimg.cc/...) কপি করে এখানে দিন।';
  }

  if (/^https?:\/\/photos\.(?:google|app\.goo\.gl)/i.test(trimmed)) {
    return 'Google Photos-এর শেয়ার লিংক সরাসরি ছবি হিসেবে কাজ করে না। উপরের "ছবি আপলোড করুন" বোতাম দিয়ে সরাসরি ফোন বা কম্পিউটার থেকে ছবি দিন।';
  }

  if (/res\.cloudinary\.com\/[^/]+\/image\/upload\/.*cloudinary-tools-uploads/i.test(trimmed)) {
    return 'Cloudinary Tools-এর অস্থায়ী লিংক কিছুক্ষণ পর মুছে যায় (404 দেখায়)। উপরের "ছবি আপলোড করুন" বোতাম দিয়ে সরাসরি আপনার ফোন থেকে ছবি আপলোড করুন।';
  }

  return null;
}
