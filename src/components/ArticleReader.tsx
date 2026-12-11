import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Minus,
  Plus,
  Share2,
} from 'lucide-react';
import { NewsArticle } from '../types/news';
import { NewsImage } from './NewsImage';

interface ArticleReaderProps {
  article: NewsArticle;
  relatedArticles: NewsArticle[];
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
  onBack: () => void;
  onSelectArticle: (article: NewsArticle) => void;
}

export const ArticleReader: React.FC<ArticleReaderProps> = ({
  article,
  relatedArticles,
  isBookmarked,
  onToggleBookmark,
  onBack,
  onSelectArticle,
}) => {
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [copied, setCopied] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [article.id]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, scrollTop / docHeight)));
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [article.id]);

  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}#article-${article.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const proseSizeClass =
    fontScale === 'sm'
      ? 'text-[16px] leading-[1.8]'
      : fontScale === 'lg'
      ? 'text-[20px] leading-[1.9]'
      : 'text-[18px] leading-[1.85]';

  return (
    <article className="relative pb-20">
      {/* Subtle compositor-only reading progress line */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] bg-[#B91C1C] dark:bg-[#F87171] origin-left z-50 pointer-events-none"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />

      {/* Reader Action Bar */}
      <div className="border-b border-[#F1D2D2] dark:border-[#422024] py-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#1A1111] dark:text-[#FAF0F0] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] transition-colors py-1.5 pr-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>প্রচ্ছদে ফিরে যান</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className="inline-flex items-center border border-[#F1D2D2] dark:border-[#422024] rounded-md bg-[#FDF2F2] dark:bg-[#1F1113]"
            role="group"
            aria-label="ফন্টের আকার পরিবর্তন"
          >
            <button
              type="button"
              onClick={() =>
                setFontScale((prev) => (prev === 'lg' ? 'md' : 'sm'))
              }
              disabled={fontScale === 'sm'}
              aria-label="লেখা ছোট করুন"
              className="px-2.5 py-2 text-xs font-medium text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#991B1B] dark:hover:text-[#FAF0F0] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-medium text-[#1A1111] dark:text-[#FAF0F0] select-none">
              অ
            </span>
            <button
              type="button"
              onClick={() =>
                setFontScale((prev) => (prev === 'sm' ? 'md' : 'lg'))
              }
              disabled={fontScale === 'lg'}
              aria-label="লেখা বড় করুন"
              className="px-2.5 py-2 text-xs font-medium text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#991B1B] dark:hover:text-[#FAF0F0] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(article.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isBookmarked
                ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
                : 'bg-transparent border-[#F1D2D2] dark:border-[#422024] text-[#1A1111] dark:text-[#FAF0F0] hover:bg-[#FDF2F2] dark:hover:bg-[#291518]'
            }`}
          >
            <Bookmark
              className="w-3.5 h-3.5"
              fill={isBookmarked ? 'currentColor' : 'none'}
            />
            <span>{isBookmarked ? 'সংরক্ষিত' : 'সংরক্ষণ করুন'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#F1D2D2] dark:border-[#422024] text-[#1A1111] dark:text-[#FAF0F0] hover:bg-[#FDF2F2] dark:hover:bg-[#291518] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#14532D] dark:text-emerald-400" />
                <span>লিংক কপি হয়েছে</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>শেয়ার</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 70/30 Asymmetric Reading Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
        <div className="lg:col-span-8">
          {/* Unboxed Metadata Kicker */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5E4B4B] dark:text-[#C7A9A9] mb-4">
            <span className="text-[#B91C1C] dark:text-[#F87171] font-semibold">
              {article.categoryLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.publishedAt}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.28] text-[#1A1111] dark:text-[#FAF0F0] headline-balance mb-5">
            {article.headline}
          </h1>

          <p className="text-lg sm:text-xl leading-relaxed text-[#4E3B3B] dark:text-[#E5CACA] mb-6">
            {article.deck}
          </p>

          {/* Author Byline */}
          <div className="py-4 border-y border-[#F1D2D2] dark:border-[#422024] mb-8 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <span className="font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                {article.author}
              </span>
              <span className="mx-2 text-[#A88282]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#5E4B4B] dark:text-[#C7A9A9]">
                {article.authorRole}
              </span>
            </div>
            <span className="text-xs text-[#5E4B4B] dark:text-[#C7A9A9]">
              প্রতিবেদন স্থান: {article.dateline}
            </span>
          </div>

          {/* Primary Photojournalism Plate */}
          {article.imageUrl && (
            <figure className="mb-9">
              <NewsImage
                key={article.id}
                src={article.imageUrl}
                alt={article.headline}
                aspectClass="aspect-[16/9]"
                className="rounded-sm"
              />
              {article.imageCaption && (
                <figcaption className="mt-2.5 text-xs italic text-[#5E4B4B] dark:text-[#C7A9A9] border-b border-[#F1D2D2] dark:border-[#422024] pb-3">
                  {article.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          {/* Long-Form Editorial Prose Column */}
          <div className={`max-w-prose space-y-6 text-[#261A1A] dark:text-[#F5E1E1] ${proseSizeClass}`}>
            {article.body.map((paragraph, idx) => (
              <React.Fragment key={idx}>
                <p
                  className={
                    idx === 0
                      ? 'first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-none first-letter:text-[#B91C1C] dark:first-letter:text-[#F87171]'
                      : ''
                  }
                >
                  {idx === 0 ? (
                    <>
                      <span className="font-semibold text-[#1A1111] dark:text-white">
                        {article.dateline}:{' '}
                      </span>
                      {paragraph}
                    </>
                  ) : (
                    paragraph
                  )}
                </p>

                {idx === 1 && article.pullQuote && (
                  <blockquote className="my-8 py-6 border-y border-[#E5BABA] dark:border-[#4B2328] font-serif text-xl sm:text-2xl italic leading-relaxed text-[#7F1D1D] dark:text-[#FCA5A5]">
                    “{article.pullQuote}”
                  </blockquote>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* 30% Margin Rail: Related Stories & Editorial Colophon */}
        <aside className="lg:col-span-4 lg:border-l lg:border-[#F1D2D2] dark:lg:border-[#422024] lg:pl-8">
          <div className="lg:sticky lg:top-24 space-y-8">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#1A1111] dark:text-[#FAF0F0] pb-3 border-b-2 border-[#B91C1C] dark:border-[#DC2626]">
                এই বিভাগের আরও খবর
              </h2>
              <div className="divide-y divide-[#F1D2D2] dark:divide-[#422024]">
                {relatedArticles.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectArticle(item)}
                    className="w-full text-left py-4 group cursor-pointer block"
                  >
                    <div className="text-xs text-[#5E4B4B] dark:text-[#C7A9A9] mb-1.5 flex items-center gap-1.5">
                      <span className="text-[#B91C1C] dark:text-[#F87171] font-medium">
                        {item.categoryLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.readTime}</span>
                    </div>
                    <h3 className="font-serif text-base font-semibold leading-snug text-[#1A1111] dark:text-[#FAF0F0] group-hover:text-[#B91C1C] dark:group-hover:text-[#FCA5A5] transition-colors">
                      {item.headline}
                    </h3>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm">
              <p className="font-serif text-sm font-bold text-[#991B1B] dark:text-[#FCA5A5] mb-2">
                গনকথা.কম সম্পাদকীয় নীতি
              </p>
              <p className="text-xs leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
                গনকথা.কম তথ্য-যাচাই ও নিরপেক্ষ সাংবাদিকতার প্রতি দায়বদ্ধ। এই প্রতিবেদন সম্পর্কে কোনো তথ্যগত সংশোধনী বা মতামত থাকলে ইমেইল করুন: news@gonokotha.com
              </p>
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
};
