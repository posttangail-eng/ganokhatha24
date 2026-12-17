import React from 'react';

interface GonokothaLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'onDark' | 'onRed';
  className?: string;
}

const LOGO_ASSET_URL =
  '/assets/aistudio/file_000000002ec08230856755e5b4a46dd1_1cafe826.png';

/**
 * গনকথা.কম — User-provided circular emblem paired with single-line Bengali broadsheet wordmark.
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

  const isOnDark = variant === 'onDark' || variant === 'onRed';

  return (
    <span
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}
    >
      <img
        src={LOGO_ASSET_URL}
        alt="গনকথা.কম লোগো"
        referrerPolicy="no-referrer"
        className={`${iconDimensions} rounded-full object-contain bg-white border ${
          isOnDark
            ? 'border-white/80 shadow-xs'
            : 'border-[#DDD8CC] dark:border-[#3A3730]'
        } shrink-0`}
      />

      <span
        className={`font-serif font-extrabold tracking-tight leading-none ${
          isOnDark
            ? 'text-white'
            : 'text-[#111110] dark:text-[#F2F0EB]'
        } ${textSize}`}
      >
        গনকথা
        <span
          className={
            isOnDark
              ? 'text-[#FCA5A5]'
              : 'text-[#991B1B] dark:text-[#F87171]'
          }
        >
          .কম
        </span>
      </span>
    </span>
  );
};
