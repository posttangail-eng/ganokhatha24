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
        className="fixed top-0 left-0 right-0 h-[3px] bg-[#991B1B] dark:bg-[#F87171] origin-left z-50 pointer-events-none"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />

      {/* Reader Action Bar */}
      <div className="border-b border-[#DDD8CC] dark:border-[#2C2A25] py-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#111110] dark:text-[#F2F0EB] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] transition-colors py-1.5 pr-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111110]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>প্রচ্ছদে ফিরে যান</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className="inline-flex items-center border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm bg-[#EFECE4] dark:bg-[#1B1A17]"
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
              className="px-2.5 py-2 text-xs font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-medium text-[#111110] dark:text-[#F2F0EB] select-none">
              অ
            </span>
            <button
              type="button"
              onClick={() =>
                setFontScale((prev) => (prev === 'sm' ? 'md' : 'lg'))
              }
              disabled={fontScale === 'lg'}
              aria-label="লেখা বড় করুন"
              className="px-2.5 py-2 text-xs font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(article.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isBookmarked
                ? 'bg-[#111110] border-[#111110] text-white dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110]'
                : 'bg-transparent border-[#C9C3B5] dark:border-[#3A3730] text-[#111110] dark:text-[#F2F0EB] hover:bg-[#EFECE4] dark:hover:bg-[#262420]'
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-sm border border-[#C9C3B5] dark:border-[#3A3730] text-[#111110] dark:text-[#F2F0EB] hover:bg-[#EFECE4] dark:hover:bg-[#262420] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#57534E] dark:text-[#A8A29E] mb-4">
            <span className="text-[#991B1B] dark:text-[#F87171] font-semibold">
              {article.categoryLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.publishedAt}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.28] text-[#111110] dark:text-[#F2F0EB] headline-balance mb-5">
            {article.headline}
          </h1>

          <p className="text-lg sm:text-xl leading-relaxed text-[#44403C] dark:text-[#D6D3CD] mb-6">
            {article.deck}
          </p>

          {/* Author Byline */}
          <div className="py-4 border-y border-[#DDD8CC] dark:border-[#2C2A25] mb-8 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <span className="font-semibold text-[#111110] dark:text-[#F2F0EB]">
                {article.author}
              </span>
              <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#57534E] dark:text-[#A8A29E]">
                {article.authorRole}
              </span>
            </div>
            <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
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
                <figcaption className="mt-2.5 text-xs italic text-[#57534E] dark:text-[#A8A29E] border-b border-[#DDD8CC] dark:border-[#2C2A25] pb-3">
                  {article.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          {/* Long-Form Editorial Prose Column */}
          <div className={`max-w-prose space-y-6 text-[#1C1917] dark:text-[#E7E4DC] ${proseSizeClass}`}>
            {article.body.map((paragraph, idx) => (
              <React.Fragment key={idx}>
                <p
                  className={
                    idx === 0
                      ? 'first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-none first-letter:text-[#991B1B] dark:first-letter:text-[#F87171]'
                      : ''
                  }
                >
                  {idx === 0 ? (
                    <>
                      <span className="font-semibold text-[#111110] dark:text-white">
                        {article.dateline}:{' '}
                      </span>
                      {paragraph}
                    </>
                  ) : (
                    paragraph
                  )}
                </p>

                {idx === 1 && article.pullQuote && (
                  <blockquote className="my-8 py-6 border-y border-[#C9C3B5] dark:border-[#3A3730] font-serif text-xl sm:text-2xl italic leading-relaxed text-[#111110] dark:text-[#F2F0EB]">
                    “{article.pullQuote}”
                  </blockquote>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* 30% Margin Rail: Related Stories & Editorial Colophon */}
        <aside className="lg:col-span-4 lg:border-l lg:border-[#DDD8CC] dark:lg:border-[#2C2A25] lg:pl-8">
          <div className="lg:sticky lg:top-24 space-y-8">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#111110] dark:text-[#F2F0EB] pb-3 border-b-2 border-[#111110] dark:border-[#E5E2DA]">
                এই বিভাগের আরও খবর
              </h2>
              <div className="divide-y divide-[#DDD8CC] dark:divide-[#2C2A25]">
                {relatedArticles.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectArticle(item)}
                    className="w-full text-left py-4 group cursor-pointer block"
                  >
                    <div className="text-xs text-[#57534E] dark:text-[#A8A29E] mb-1.5 flex items-center gap-1.5">
                      <span className="text-[#991B1B] dark:text-[#F87171] font-medium">
                        {item.categoryLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.readTime}</span>
                    </div>
                    <h3 className="font-serif text-base font-semibold leading-snug text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors">
                      {item.headline}
                    </h3>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-5 bg-[#EFECE4] dark:bg-[#1B1A17] border border-[#DDD8CC] dark:border-[#2C2A25] rounded-sm">
              <p className="font-serif text-sm font-bold text-[#111110] dark:text-[#F2F0EB] mb-2">
                গনকথা.কম সম্পাদকীয় নীতি
              </p>
              <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                গনকথা.কম তথ্য-যাচাই ও নিরপেক্ষ সাংবাদিকতার প্রতি দায়বদ্ধ। এই প্রতিবেদন সম্পর্কে কোনো তথ্যগত সংশোধনী বা মতামত থাকলে ইমেইল করুন: news@gonokotha.com
              </p>
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
};
