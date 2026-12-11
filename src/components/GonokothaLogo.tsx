import React from 'react';

interface GonokothaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'onRed';
  className?: string;
}

const LOGO_ASSET_URL =
  '/assets/aistudio/file_000000002ec08230856755e5b4a46dd1_1cafe826.png';

/**
 * গনকথা.কম — User-provided circular emblem paired with single-line Bengali wordmark.
 */
export const GonokothaLogo: React.FC<GonokothaLogoProps> = ({
  size = 'md',
  variant = 'default',
  className = '',
}) => {
  const iconDimensions =
    size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  const textSize =
    size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : size === 'sm'
      ? 'text-lg'
      : 'text-xl sm:text-2xl';

  const isOnRed = variant === 'onRed';

  return (
    <span
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}
    >
      <img
        src={LOGO_ASSET_URL}
        alt="গনকথা.কম লোগো"
        referrerPolicy="no-referrer"
        className={`${iconDimensions} rounded-full object-contain bg-white border ${
          isOnRed
            ? 'border-white/80 shadow-xs'
            : 'border-[#F1D2D2] dark:border-[#422024]'
        } shrink-0`}
      />

      <span
        className={`font-serif font-extrabold tracking-tight leading-none ${
          isOnRed
            ? 'text-white'
            : 'text-[#1A1111] dark:text-[#FAF0F0]'
        } ${textSize}`}
      >
        গনকথা
        <span
          className={
            isOnRed
              ? 'text-[#FECACA]'
              : 'text-[#B91C1C] dark:text-[#F87171]'
          }
        >
          .কম
        </span>
      </span>
    </span>
  );
};
