import React, { useEffect, useMemo, useState } from 'react';
import { Newspaper } from 'lucide-react';
import {
  getCachedMediaUrl,
  isMediaReference,
  resolveMediaUrl,
} from '../services/mediaService';
import { getNewsImageCandidates } from '../utils/imageUrl';

interface NewsImageProps {
  src?: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export const NewsImage: React.FC<NewsImageProps> = ({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
}) => {
  const isMedia = isMediaReference(src);
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(() =>
    getCachedMediaUrl(src)
  );
  const [resolvingMedia, setResolvingMedia] = useState<boolean>(() =>
    Boolean(isMedia && !getCachedMediaUrl(src))
  );

  useEffect(() => {
    let cancelled = false;

    if (!src) {
      setResolvedSrc(undefined);
      setResolvingMedia(false);
      return;
    }

    if (!isMediaReference(src)) {
      setResolvedSrc(src);
      setResolvingMedia(false);
      return;
    }

    const cached = getCachedMediaUrl(src);
    if (cached) {
      setResolvedSrc(cached);
      setResolvingMedia(false);
      return;
    }

    setResolvedSrc(undefined);
    setResolvingMedia(true);

    void resolveMediaUrl(src).then((dataUrl) => {
      if (cancelled) return;
      setResolvedSrc(dataUrl);
      setResolvingMedia(false);
    });

    return () => {
      cancelled = true;
    };
  }, [src]);

  const candidates = useMemo(
    () => getNewsImageCandidates(resolvedSrc),
    [resolvedSrc]
  );
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [resolvedSrc]);

  if (resolvingMedia) {
    return (
      <div
        className={`${aspectClass} w-full bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] animate-pulse ${className}`}
        role="img"
        aria-label={alt}
      />
    );
  }

  const activeSrc = candidates[candidateIndex];

  if (!activeSrc) {
    return (
      <div
        className={`${aspectClass} w-full bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Newspaper className="w-8 h-8 text-[#B91C1C]/65 dark:text-[#F87171]/65 mb-2" />
        <span className="font-serif text-xs text-[#5E4B4B] dark:text-[#C7A9A9] max-w-[22ch] line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`${aspectClass} w-full overflow-hidden bg-[#FDF2F2] dark:bg-[#1F1113] ${className}`}
    >
      <img
        src={activeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          setCandidateIndex((prev) => prev + 1);
        }}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      />
    </div>
  );
};
