import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  Minus,
  Newspaper,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import { NewsImage } from './NewsImage';
import { NewsArticle } from '../types/news';
import {
  formatBanglaCalendarDate,
  formatBengaliDayAndDate,
  formatBengaliYear,
  getDhakaDateParts,
  toBengaliDigits,
} from '../utils/bengaliDate';

interface EPaperViewerProps {
  articles: NewsArticle[];
  bookmarks: string[];
  onToggleBookmark: (id: string) => void;
  onOpenFullArticle: (article: NewsArticle) => void;
  onBack: () => void;
  initialPage?: number;
  currentTime: Date;
}

interface EPaperPageMeta {
  pageNumber: number;
  title: string;
  shortLabel: string;
  sectionLabel: string;
}

const EPAPER_PAGES: EPaperPageMeta[] = [
  {
    pageNumber: 1,
    title: 'প্রথম পাতা',
    shortLabel: 'প্রথম পাতা',
    sectionLabel: 'প্রচ্ছদ ও প্রধান সংবাদ',
  },
  {
    pageNumber: 2,
    title: 'দেশ ও রাজনীতি',
    shortLabel: 'দেশ-রাজনীতি',
    sectionLabel: 'বাংলাদেশ ও রাজনৈতিক সংবাদ',
  },
  {
    pageNumber: 3,
    title: 'অর্থনীতি ও বিশ্ব',
    shortLabel: 'অর্থনীতি-বিশ্ব',
    sectionLabel: 'অর্থনীতি, আন্তর্জাতিক ও প্রযুক্তি',
  },
  {
    pageNumber: 4,
    title: 'শেষ পাতা',
    shortLabel: 'শেষ পাতা',
    sectionLabel: 'সম্পাদকীয়, খেলাধুলা ও সংস্কৃতি',
  },
];

const ZOOM_STEPS = [80, 90, 100, 110, 120];
const LOGO_ASSET_URL =
  '/assets/aistudio/file_000000002ec08230856755e5b4a46dd1_1cafe826.png';

function computeIssueNumber(date: Date): number {
  const { year, month, day } = getDhakaDateParts(date);
  const startOfYear = Date.UTC(year, 0, 1);
  const today = Date.UTC(year, month - 1, day);
  return Math.max(1, Math.floor((today - startOfYear) / 86_400_000) + 1);
}

/** Extract concise Bengali summary bullet points directly from real article prose. */
function extractBullets(article: NewsArticle, maxItems = 3): string[] {
  const source = [article.deck, ...article.body].join(' ');
  const sentences = source
    .split(/[।!?]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 22 && s.length <= 130);
  if (sentences.length > 0) {
    return sentences.slice(0, maxItems);
  }
  return [article.deck];
}

interface ClippingModalProps {
  article: NewsArticle;
  isBookmarked: boolean;
  onToggleBookmark: (id: string) => void;
  onOpenFullArticle: (article: NewsArticle) => void;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}

const ClippingModal: React.FC<ClippingModalProps> = ({
  article,
  isBookmarked,
  onToggleBookmark,
  onOpenFullArticle,
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
}) => {
  const [fontScale, setFontScale] = useState<number>(100);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const handleCopy = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#article-${article.slug}`;
    const text = `${article.headline}\n\n${article.deck}\n\nপড়ুন গনকথা.কম ই-পেপারে: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored gracefully
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="epaper-clipping-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white text-[#111110] dark:bg-[#1A1917] dark:text-[#F2F0EB] border-2 border-[#111110] dark:border-[#3A3730] rounded-sm shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clipping Header Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#F1F5F9] dark:bg-[#262420] border-b border-[#CBD5E1] dark:border-[#3A3730] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]">
            <Newspaper className="w-4 h-4 text-[#0077C8] dark:text-[#60A5FA]" />
            <span>সংবাদ ক্লিপিং</span>
            <span aria-hidden="true" className="text-[#64748B]">
              ·
            </span>
            <span className="text-[#C81E1E] dark:text-[#F87171]">
              {article.categoryLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#1A1917] rounded-sm">
              <button
                type="button"
                onClick={() => setFontScale((s) => Math.max(85, s - 10))}
                aria-label="লেখা ছোট করুন"
                className="px-2 py-1 text-xs font-bold hover:bg-[#F1F5F9] dark:hover:bg-[#262420] cursor-pointer"
              >
                অ-
              </button>
              <span className="px-1.5 text-[11px] tabular-nums text-[#475569] dark:text-[#A8A29E] border-x border-[#CBD5E1] dark:border-[#3A3730]">
                {toBengaliDigits(fontScale)}%
              </span>
              <button
                type="button"
                onClick={() => setFontScale((s) => Math.min(135, s + 10))}
                aria-label="লেখা বড় করুন"
                className="px-2 py-1 text-xs font-bold hover:bg-[#F1F5F9] dark:hover:bg-[#262420] cursor-pointer"
              >
                অ+
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="ক্লিপিং বন্ধ করুন"
              className="p-1.5 rounded-sm border border-[#CBD5E1] dark:border-[#3A3730] hover:bg-[#111110] hover:text-white dark:hover:bg-[#F2F0EB] dark:hover:text-[#111110] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Clipping Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
          <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-[#A8A29E] mb-2">
            <span className="font-semibold text-[#C81E1E] dark:text-[#F87171]">
              {article.author} ▶
            </span>
            <span aria-hidden="true">·</span>
            <span>{article.dateline}</span>
            <span aria-hidden="true">·</span>
            <span>{article.publishedAt}</span>
          </div>

          <h2
            id="epaper-clipping-title"
            className="font-serif text-2xl sm:text-3xl font-bold leading-[1.28] text-[#111110] dark:text-[#F2F0EB] headline-balance mb-3"
          >
            {article.headline}
          </h2>

          <p className="text-sm sm:text-base leading-relaxed text-[#334155] dark:text-[#D6D3CD] pb-4 mb-5 border-b border-[#CBD5E1] dark:border-[#3A3730]">
            {article.deck}
          </p>

          {article.imageUrl && (
            <figure className="mb-5">
              <NewsImage
                src={article.imageUrl}
                alt={article.headline}
                aspectClass="aspect-[16/9]"
                className="border border-[#CBD5E1] dark:border-[#3A3730]"
              />
              {article.imageCaption && (
                <figcaption className="mt-1.5 font-serif text-xs italic text-[#475569] dark:text-[#A8A29E]">
                  {article.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div
            className="space-y-4 font-serif text-[#1E293B] dark:text-[#E7E4DC] leading-[1.82]"
            style={{ fontSize: `${fontScale}%` }}
          >
            {article.body.map((para, idx) => (
              <p
                key={idx}
                className={
                  idx === 0
                    ? 'first-letter:text-4xl first-letter:font-bold first-letter:float-left first-letter:mr-2 first-letter:leading-none first-letter:text-[#C81E1E] dark:first-letter:text-[#F87171]'
                    : ''
                }
              >
                {para}
              </p>
            ))}
          </div>

          {article.pullQuote && (
            <blockquote className="my-6 py-4 border-y-2 border-[#0077C8]/40 dark:border-[#60A5FA]/40 font-serif text-lg sm:text-xl italic text-[#0F172A] dark:text-[#F2F0EB] text-center">
              “{article.pullQuote}”
            </blockquote>
          )}

          <div className="mt-6 pt-4 border-t border-[#CBD5E1] dark:border-[#3A3730] text-xs text-[#475569] dark:text-[#A8A29E]">
            <span className="font-semibold text-[#111110] dark:text-[#F2F0EB]">
              {article.author}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{article.authorRole}</span>
          </div>
        </div>

        {/* Clipping Footer Actions */}
        <div className="px-4 sm:px-6 py-3 bg-[#F1F5F9] dark:bg-[#262420] border-t border-[#CBD5E1] dark:border-[#3A3730] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#1A1917] rounded-sm disabled:opacity-40 hover:border-[#111110] dark:hover:border-[#F2F0EB] cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>আগের খবর</span>
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#1A1917] rounded-sm disabled:opacity-40 hover:border-[#111110] dark:hover:border-[#F2F0EB] cursor-pointer whitespace-nowrap"
            >
              <span>পরের খবর</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleBookmark(article.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer whitespace-nowrap ${
                isBookmarked
                  ? 'bg-[#111110] border-[#111110] text-white dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110]'
                  : 'bg-white dark:bg-[#1A1917] border-[#CBD5E1] dark:border-[#3A3730] hover:border-[#111110]'
              }`}
            >
              <Bookmark
                className="w-3.5 h-3.5"
                fill={isBookmarked ? 'currentColor' : 'none'}
              />
              <span>{isBookmarked ? 'সংরক্ষিত' : 'সংরক্ষণ'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#1A1917] border border-[#CBD5E1] dark:border-[#3A3730] hover:border-[#111110] rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>কপি হয়েছে</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>শেয়ার লিংক</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullArticle(article);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#0077C8] hover:bg-[#005B9A] text-white rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>পূর্ণ পাতায়</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ContinuationProps {
  pageNum: number;
  columnNum: number;
  onJump: (page: number) => void;
  isNight: boolean;
}

const ContinuationMarker: React.FC<ContinuationProps> = ({
  pageNum,
  columnNum,
  onJump,
  isNight,
}) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onJump(pageNum);
    }}
    className={`mt-1.5 ml-auto block text-[10px] font-bold tracking-tight hover:underline cursor-pointer ${
      isNight ? 'text-[#E2E8F0]' : 'text-[#111110]'
    }`}
    title={`পৃষ্ঠা ${toBengaliDigits(pageNum)}-এ যান`}
  >
    <span className={isNight ? 'text-[#F87171]' : 'text-[#C81E1E]'}>▶▶</span>{' '}
    পৃষ্ঠা {toBengaliDigits(pageNum)}, ক. {toBengaliDigits(columnNum)}
  </button>
);

export const EPaperViewer: React.FC<EPaperViewerProps> = ({
  articles,
  bookmarks,
  onToggleBookmark,
  onOpenFullArticle,
  onBack,
  initialPage = 1,
  currentTime,
}) => {
  const [currentPage, setCurrentPage] = useState<number>(() =>
    Math.min(4, Math.max(1, initialPage))
  );
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [editionDate, setEditionDate] = useState<Date>(() => currentTime);
  const [paperTheme, setPaperTheme] = useState<'print' | 'night'>('print');
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);

  const isNight = paperTheme === 'night';
  const paperBg = isNight ? 'bg-[#17181A] text-[#F1F5F9]' : 'bg-white text-[#111111]';
  const inkText = isNight ? 'text-[#F8FAFC]' : 'text-[#111111]';
  const bodyText = isNight ? 'text-[#CBD5E1]' : 'text-[#1F2937]';
  const mutedText = isNight ? 'text-[#94A3B8]' : 'text-[#475569]';
  const colRule = isNight ? 'border-[#334155]' : 'border-[#CBD5E1]';
  const divideCol = isNight ? 'divide-[#334155]' : 'divide-[#CBD5E1]';
  const boldRule = isNight ? 'border-[#94A3B8]' : 'border-[#111111]';
  const skyText = isNight ? 'text-[#38BDF8]' : 'text-[#0077C8]';
  const redText = isNight ? 'text-[#F87171]' : 'text-[#C81E1E]';
  const orangeText = isNight ? 'text-[#FB923C]' : 'text-[#C2410C]';
  const hoverCard = isNight ? 'hover:bg-[#1E293B]/60' : 'hover:bg-[#F0F9FF]/80';

  // Sync URL hash with current e-paper page
  useEffect(() => {
    try {
      window.history.replaceState(null, '', `#epaper-${currentPage}`);
    } catch {
      // Ignore history restrictions
    }
  }, [currentPage]);

  // Keyboard navigation between broadsheet pages
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (selectedArticle) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(4, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedArticle]);

  // Track fullscreen change
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && viewerContainerRef.current?.requestFullscreen) {
        await viewerContainerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  // Generate 7 recent dates for edition selector
  const editionOptions = useMemo(() => {
    const options: { label: string; iso: string; date: Date }[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(currentTime.getTime() - i * 86_400_000);
      const { year, month, day } = getDhakaDateParts(d);
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      options.push({
        label:
          i === 0
            ? `আজকের সংখ্যা (${formatBengaliDayAndDate(d)})`
            : formatBengaliDayAndDate(d),
        iso,
        date: d,
      });
    }
    return options;
  }, [currentTime]);

  const activeIso = useMemo(() => {
    const { year, month, day } = getDhakaDateParts(editionDate);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }, [editionDate]);

  // Helper to safely pick unique stories while gracefully falling back if catalog is small
  const edition = useMemo(() => {
    const all = articles.length > 0 ? articles : [];
    const pick = (preferred: NewsArticle[], fallbackOffset: number): NewsArticle | null => {
      if (preferred.length > 0) return preferred[0];
      if (all.length === 0) return null;
      return all[fallbackOffset % all.length];
    };

    const lead = pick(
      all.filter((a) => a.tier === 'lead'),
      0
    );
    const others = all.filter((a) => a.id !== lead?.id);

    const earLeft = others.find((a) => a.category === 'culture') ?? others[0] ?? lead;
    const earMid = others.find((a) => a.category === 'international') ?? others[1] ?? lead;
    const earQuote = others.find((a) => a.pullQuote) ?? others[2] ?? lead;

    const sideRailStory = others.find((a) => a.category === 'politics') ?? others[0] ?? lead;
    const rightLeadPhoto =
      others.find((a) => a.imageUrl && a.id !== earLeft?.id && a.id !== sideRailStory?.id) ??
      others.find((a) => a.imageUrl) ??
      others[1] ??
      lead;
    const subLead =
      others.find((a) => a.category === 'tech' && a.id !== lead?.id) ??
      others[2] ??
      lead;

    const midRow = [
      others.find((a) => a.category === 'opinion') ?? others[3] ?? lead,
      others.find((a) => a.category === 'economy') ?? others[4] ?? lead,
      others.find((a) => a.category === 'sports') ?? others[5] ?? lead,
      others.find((a) => a.category === 'bangladesh') ?? others[6] ?? lead,
    ].filter((x): x is NewsArticle => Boolean(x));

    const bottomLeft = [
      others.find((a) => a.id !== lead?.id && a.category === 'international') ?? others[7] ?? lead,
      others.find((a) => a.imageUrl && a.category === 'culture') ??
        others.find((a) => a.imageUrl && a.id !== lead?.id) ??
        others[8] ??
        lead,
    ].filter((x): x is NewsArticle => Boolean(x));

    const spotlight =
      all.find((a) => a.tier === 'featured' && a.imageUrl) ??
      all.find((a) => a.imageUrl && a.id !== lead?.id) ??
      lead;

    // Inner pages
    const page2List = all.filter((a) => a.category === 'bangladesh' || a.category === 'politics');
    const page3List = all.filter(
      (a) => a.category === 'economy' || a.category === 'international' || a.category === 'tech'
    );
    const page4Opinion = all.filter((a) => a.category === 'opinion');
    const page4Sports = all.filter((a) => a.category === 'sports');
    const page4Culture = all.filter((a) => a.category === 'culture');

    return {
      lead,
      earLeft,
      earMid,
      earQuote,
      sideRailStory,
      rightLeadPhoto,
      subLead,
      midRow,
      bottomLeft,
      spotlight,
      page2: page2List.length >= 2 ? page2List : all.slice(0, 4),
      page3: page3List.length >= 2 ? page3List : all.slice(0, 4),
      page4Opinion: page4Opinion.length > 0 ? page4Opinion : all.slice(0, 2),
      page4Sports: page4Sports.length > 0 ? page4Sports : all.slice(1, 3),
      page4Culture: page4Culture.length > 0 ? page4Culture : all.slice(2, 4),
    };
  }, [articles]);

  const activePageMeta = EPAPER_PAGES[currentPage - 1];
  const issueNo = computeIssueNumber(editionDate);
  const { weekdayBn } = getDhakaDateParts(editionDate);
  const selectedArticleIndex = selectedArticle
    ? articles.findIndex((a) => a.id === selectedArticle.id)
    : -1;

  const goToPage = (pageNum: number) => {
    setCurrentPage(Math.min(4, Math.max(1, pageNum)));
    sheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderByline = (article: NewsArticle) => (
    <span className={`inline-block text-[10px] font-bold ${redText} mr-1.5`}>
      {article.author} <span>▶</span>
    </span>
  );

  // Reusable Kaler Kantho-style dense column block
  const renderDenseStory = (
    article: NewsArticle,
    opts?: {
      kicker?: string;
      kickerColor?: string;
      showPhoto?: boolean;
      photoAspect?: string;
      headlineClass?: string;
      bodyLines?: string;
      showBullets?: boolean;
      continuePage?: number;
      continueCol?: number;
      compact?: boolean;
    }
  ) => {
    const {
      kicker,
      kickerColor = orangeText,
      showPhoto = false,
      photoAspect = 'aspect-[4/3]',
      headlineClass = 'text-[16px] sm:text-[17px] leading-[1.24]',
      bodyLines = 'line-clamp-5',
      showBullets = false,
      continuePage,
      continueCol = 1,
      compact = false,
    } = opts || {};

    const bullets = showBullets ? extractBullets(article, 3) : [];

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setSelectedArticle(article)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedArticle(article);
          }
        }}
        className={`group cursor-pointer rounded-[1px] transition-colors p-1.5 -m-1.5 ${hoverCard} focus-visible:outline-2 focus-visible:outline-[#0077C8]`}
        title="ক্লিক করে বড় করে পড়ুন"
      >
        {kicker && (
          <div className={`text-[11px] font-bold ${kickerColor} leading-tight mb-0.5`}>
            {kicker}
          </div>
        )}
        <h3
          className={`font-serif font-extrabold ${inkText} group-hover:text-[#0077C8] transition-colors headline-balance ${headlineClass} ${
            compact ? 'mb-1' : 'mb-1.5'
          }`}
        >
          {article.headline}
        </h3>

        {showPhoto && article.imageUrl && (
          <figure className="mb-1.5">
            <NewsImage
              src={article.imageUrl}
              alt={article.headline}
              aspectClass={photoAspect}
              className={`border ${colRule}`}
            />
            {article.imageCaption && !compact && (
              <figcaption className={`mt-0.5 text-[9.5px] leading-tight ${mutedText} line-clamp-2`}>
                {article.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {showBullets && bullets.length > 0 && (
          <ul className="my-1.5 space-y-1 text-[10.5px] leading-[1.35]">
            {bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-1.5 mt-1.5 bg-[#C81E1E] shrink-0"
                />
                <span className={`font-semibold ${inkText}`}>{b}</span>
              </li>
            ))}
          </ul>
        )}

        <p
          className={`font-serif text-[11px] sm:text-[11.5px] leading-[1.55] ${bodyText} text-justify ${bodyLines}`}
        >
          {renderByline(article)}
          {article.body[0] || article.deck}
        </p>

        {continuePage && (
          <ContinuationMarker
            pageNum={continuePage}
            columnNum={continueCol}
            onJump={goToPage}
            isNight={isNight}
          />
        )}
      </div>
    );
  };

  // Running header for inner pages (Pages 2, 3, 4)
  const renderInnerHeader = (meta: EPaperPageMeta) => (
    <header className="mb-4">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b-2 ${
          isNight ? 'border-[#38BDF8]' : 'border-[#0077C8]'
        } text-[11px]`}
      >
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 bg-[#0077C8] text-white font-bold">
            পৃষ্ঠা {toBengaliDigits(meta.pageNumber)}
          </span>
          <span className={`font-bold ${inkText}`}>{meta.title}</span>
        </div>
        <span className={`font-serif text-base font-black ${inkText}`}>
          গনকথা<span className={redText}>.কম</span>
        </span>
        <span className={mutedText}>
          {formatBengaliDayAndDate(editionDate)} · {formatBanglaCalendarDate(editionDate)}
        </span>
      </div>
      <div className={`pt-2 pb-1.5 border-b ${boldRule} flex items-baseline justify-between gap-2`}>
        <h2 className={`font-serif text-2xl sm:text-3xl font-extrabold ${inkText}`}>
          {meta.title}
        </h2>
        <span className={`text-xs font-semibold ${skyText}`}>{meta.sectionLabel}</span>
      </div>
    </header>
  );

  // Page 1 — Authentic Kaler Kantho-Inspired Front Broadsheet
  const renderPage1 = () => {
    const leadBullets = edition.lead ? extractBullets(edition.lead, 4) : [];
    const midWideStory = edition.midRow[1];
    const midWideBullets = midWideStory ? extractBullets(midWideStory, 3) : [];
    const midCol4Story = edition.midRow[3];
    const midCol4Bullets = midCol4Story ? extractBullets(midCol4Story, 3) : [];

    return (
      <div className="relative">
        {/* Left Vertical Edge Spine Tab (Desktop printed edition look) */}
        <div
          aria-hidden="true"
          className="hidden lg:flex items-center justify-center absolute -left-8 top-[300px] bottom-24 w-5 bg-[#111111] text-white select-none rounded-r-xs"
        >
          <span className="font-serif text-[10px] font-bold tracking-widest [writing-mode:vertical-rl] rotate-180">
            গনকথা.কম · ই-পেপার
          </span>
        </div>

        {/* === SIGNATURE MASTHEAD (Left Ear + Giant Centered Title + Blue Badge + Right Day) === */}
        <header className="mb-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end pb-2">
            {/* Left Ear Promo Thumbnail */}
            <div className="hidden lg:flex lg:col-span-2 flex-col">
              {edition.earLeft && (
                <button
                  type="button"
                  onClick={() => setSelectedArticle(edition.earLeft!)}
                  className="text-left group cursor-pointer"
                >
                  <div className="border border-[#0077C8]/40 overflow-hidden">
                    <NewsImage
                      src={edition.earLeft.imageUrl}
                      alt={edition.earLeft.headline}
                      aspectClass="aspect-[4/3]"
                    />
                  </div>
                  <span className="block bg-[#EA580C] text-white text-[9.5px] font-bold px-1.5 py-0.5 truncate">
                    {edition.earLeft.categoryLabel} · বিস্তারিত পাতা ৪
                  </span>
                </button>
              )}
            </div>

            {/* Center Giant Broadsheet Wordmark */}
            <div className="lg:col-span-7 flex flex-col items-center justify-center text-center">
              <span className={`font-serif text-xs sm:text-sm font-bold ${skyText} tracking-wide mb-0.5`}>
                সত্যের কথা সবার আগে
              </span>
              <div className="flex items-center justify-center gap-3">
                <img
                  src={LOGO_ASSET_URL}
                  alt="গনকথা.কম লোগো"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 sm:w-14 sm:h-14 rounded-full object-contain bg-white border border-[#CBD5E1] shrink-0"
                />
                <h1
                  className={`font-serif text-4xl sm:text-6xl lg:text-[62px] font-black leading-[0.95] tracking-tight ${inkText}`}
                >
                  গনকথা
                  <span className={redText}>.কম</span>
                </h1>
              </div>
            </div>

            {/* Right Blue Digital Edition Badge + Weekday Stamp */}
            <div className="lg:col-span-3 flex items-center justify-center lg:justify-end gap-3">
              <button
                type="button"
                onClick={() => goToPage(1)}
                className="inline-flex flex-col items-center justify-center w-20 h-20 rounded-full bg-[#0077C8] text-white border-2 border-[#38BDF8] shadow-sm shrink-0 cursor-pointer hover:bg-[#005B9A] transition-colors"
              >
                <span className="text-[9px] font-semibold leading-tight opacity-90">
                  ডিজিটাল
                </span>
                <span className="font-serif text-sm font-black leading-tight">
                  ই-পেপার
                </span>
                <span className="text-[9px] font-semibold border-t border-white/40 pt-0.5 mt-0.5">
                  সংখ্যা {toBengaliDigits(issueNo)}
                </span>
              </button>

              <div className={`text-right border-l pl-3 ${colRule} shrink-0`}>
                <div className={`font-serif text-base sm:text-lg font-extrabold ${redText} leading-tight`}>
                  {weekdayBn}
                </div>
                <div className={`text-[11px] font-bold ${inkText}`}>
                  আজ ৪ পৃষ্ঠা
                </div>
                <div className={`text-[10px] ${mutedText}`}>ঢাকা সংস্করণ</div>
              </div>
            </div>
          </div>

          {/* Thin Date & Issue Metadata Ribbon */}
          <div
            className={`py-1 px-2 border-y ${
              isNight ? 'border-[#334155] bg-[#1E293B]/60' : 'border-[#0077C8]/40 bg-[#F8FAFC]'
            } flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold`}
          >
            <span className={skyText}>
              www.gonokotha.com · বর্ষ ১ · সংখ্যা {toBengaliDigits(issueNo)}
            </span>
            <span className={inkText}>
              {formatBengaliDayAndDate(editionDate)} · {formatBanglaCalendarDate(editionDate)}
            </span>
            <span className={mutedText}>ঢাকা সংস্করণ · ডিজিটাল মুদ্রণ</span>
          </div>

          {/* 3-Box Newspaper Ear Teaser Strip (Orange | Sky-Blue | Quote Box) */}
          <div className="mt-2 grid grid-cols-1 md:grid-cols-12 gap-2">
            {/* Box 1: Saffron/Orange Promo Box */}
            {edition.earLeft && (
              <button
                type="button"
                onClick={() => setSelectedArticle(edition.earLeft!)}
                className="md:col-span-4 flex items-stretch overflow-hidden bg-[#EA580C] text-white text-left cursor-pointer hover:brightness-95 transition"
              >
                <div className="flex-1 p-2 flex flex-col justify-center">
                  <span className="text-[10px] font-semibold opacity-90">
                    {edition.earLeft.categoryLabel}
                  </span>
                  <span className="font-serif text-xs font-extrabold leading-snug line-clamp-2">
                    {edition.earLeft.headline}
                  </span>
                  <span className="text-[9.5px] font-bold mt-0.5 opacity-95">
                    বিস্তারিত · পৃষ্ঠা ৪
                  </span>
                </div>
              </button>
            )}

            {/* Box 2: Soft Sky-Blue Feature Box */}
            {edition.earMid && (
              <button
                type="button"
                onClick={() => setSelectedArticle(edition.earMid!)}
                className={`md:col-span-4 flex items-stretch overflow-hidden text-left cursor-pointer border ${
                  isNight
                    ? 'bg-[#0C4A6E]/50 border-[#0284C7] text-[#E0F2FE]'
                    : 'bg-[#E0F2FE] border-[#7DD3FC] text-[#0C4A6E]'
                } hover:brightness-95 transition`}
              >
                {edition.earMid.imageUrl && (
                  <div className="w-16 shrink-0 overflow-hidden">
                    <NewsImage
                      src={edition.earMid.imageUrl}
                      alt={edition.earMid.headline}
                      aspectClass="h-full aspect-square"
                    />
                  </div>
                )}
                <div className="flex-1 p-2 flex flex-col justify-center min-w-0">
                  <span className="font-serif text-[11.5px] font-bold leading-snug line-clamp-2">
                    {edition.earMid.headline}
                  </span>
                  <span className={`text-[9.5px] font-extrabold mt-0.5 ${skyText}`}>
                    বিশ্ব সংবাদ · পৃষ্ঠা ৩
                  </span>
                </div>
              </button>
            )}

            {/* Box 3: Quotation Highlight Box */}
            {edition.earQuote && (
              <button
                type="button"
                onClick={() => setSelectedArticle(edition.earQuote!)}
                className={`md:col-span-4 flex items-center gap-2 p-2 text-left cursor-pointer border ${
                  isNight
                    ? 'bg-[#1E293B]/60 border-[#334155] text-[#F1F5F9]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#1E293B]'
                } hover:brightness-95 transition`}
              >
                <span
                  aria-hidden="true"
                  className={`font-serif text-3xl font-black leading-none self-start -mt-1 ${skyText}`}
                >
                  “
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-[10.5px] font-bold leading-snug line-clamp-2">
                    {edition.earQuote.pullQuote || edition.earQuote.deck}
                  </p>
                  <span className={`block text-[9.5px] font-semibold mt-0.5 ${redText}`}>
                    — {edition.earQuote.author}
                  </span>
                </div>
              </button>
            )}
          </div>
        </header>

        {/* === MAIN UPPER BROADSHEET (Left Rail 2 cols + Giant Lead Spread 10 cols) === */}
        <div
          className={`pt-3 pb-4 border-t-2 ${boldRule} border-b-2 grid grid-cols-1 lg:grid-cols-12 gap-4`}
        >
          {/* Left Narrow Portrait Rail */}
          <div className={`lg:col-span-2 lg:pr-3 lg:border-r ${colRule}`}>
            {edition.sideRailStory &&
              renderDenseStory(edition.sideRailStory, {
                kicker: edition.sideRailStory.categoryLabel,
                kickerColor: redText,
                showPhoto: Boolean(edition.sideRailStory.imageUrl),
                photoAspect: 'aspect-[3/4]',
                headlineClass: 'text-[15px] leading-[1.24]',
                bodyLines: 'line-clamp-[9]',
                continuePage: 2,
                continueCol: 1,
              })}
          </div>

          {/* Main Lead Zone (10 Cols) */}
          <div className="lg:col-span-10 space-y-4">
            {/* Giant Banner Headline Across the Lead */}
            {edition.lead && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticle(edition.lead!)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedArticle(edition.lead!);
                  }
                }}
                className={`group cursor-pointer rounded-[1px] p-1.5 -m-1.5 ${hoverCard}`}
                title="ক্লিক করে বড় করে পড়ুন"
              >
                <h2
                  className={`font-serif text-3xl sm:text-4xl lg:text-[42px] font-black leading-[1.12] tracking-tight ${inkText} group-hover:text-[#0077C8] transition-colors headline-balance mb-3`}
                >
                  {edition.lead.headline}
                </h2>

                {/* 3-Part Lead Composition: Text Col | Lead Graphic+Bullets | Side Companion Photo */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Lead Body Text */}
                  <div className={`md:col-span-3 md:pr-3 md:border-r ${colRule}`}>
                    <p className={`font-serif text-[11.5px] leading-[1.6] ${bodyText} text-justify`}>
                      {renderByline(edition.lead)}
                      {edition.lead.body[0] || edition.lead.deck}
                    </p>
                    <p className={`font-serif text-[11.5px] leading-[1.6] ${bodyText} text-justify mt-2 line-clamp-5`}>
                      {edition.lead.body[1] || ''}
                    </p>
                  </div>

                  {/* Center Lead Feature + Sky-Blue Bullet Summary Box */}
                  <div className="md:col-span-5 space-y-2.5">
                    {edition.lead.deck && (
                      <div
                        className={`text-xs font-extrabold ${orangeText} pb-1 border-b ${
                          isNight ? 'border-[#334155]' : 'border-[#CBD5E1]'
                        }`}
                      >
                        {edition.lead.deck}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                      {edition.lead.imageUrl && (
                        <div className="sm:col-span-6">
                          <NewsImage
                            src={edition.lead.imageUrl}
                            alt={edition.lead.headline}
                            aspectClass="aspect-[4/3]"
                            className={`border ${colRule}`}
                          />
                        </div>
                      )}
                      <ul
                        className={`${
                          edition.lead.imageUrl ? 'sm:col-span-6' : 'sm:col-span-12'
                        } space-y-1.5 text-[10.5px] leading-[1.35] p-2 ${
                          isNight ? 'bg-[#0F172A] border border-[#334155]' : 'bg-[#F0F9FF] border border-[#BAE6FD]'
                        }`}
                      >
                        {leadBullets.slice(0, 4).map((b, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span
                              aria-hidden="true"
                              className="inline-block w-1.5 h-1.5 mt-1.5 bg-[#0077C8] shrink-0"
                            />
                            <span className={`font-semibold ${inkText}`}>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Horizontal Secondary Sub-Lead Directly Beneath */}
                    {edition.subLead && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedArticle(edition.subLead!);
                        }}
                        className={`pt-2.5 border-t ${boldRule} cursor-pointer group/sub`}
                      >
                        <h3 className={`font-serif text-lg sm:text-[21px] font-extrabold ${inkText} group-hover/sub:text-[#0077C8] leading-tight mb-1`}>
                          {edition.subLead.headline}
                        </h3>
                        <p className={`font-serif text-[11px] leading-[1.52] ${bodyText} text-justify line-clamp-3`}>
                          {renderByline(edition.subLead)}
                          {edition.subLead.body[0] || edition.subLead.deck}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right Companion Photo Story */}
                  <div className={`md:col-span-4 md:pl-3 md:border-l ${colRule}`}>
                    {edition.rightLeadPhoto && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedArticle(edition.rightLeadPhoto!);
                        }}
                        className="cursor-pointer group/rt"
                      >
                        <NewsImage
                          src={edition.rightLeadPhoto.imageUrl}
                          alt={edition.rightLeadPhoto.headline}
                          aspectClass="aspect-[4/3]"
                          className={`border ${colRule}`}
                        />
                        <p className={`mt-1 text-[10px] leading-snug ${mutedText}`}>
                          <span className={`font-bold ${inkText}`}>
                            {edition.rightLeadPhoto.headline}।{' '}
                          </span>
                          {edition.rightLeadPhoto.imageCaption || edition.rightLeadPhoto.deck}
                        </p>
                        <ContinuationMarker
                          pageNum={3}
                          columnNum={2}
                          onJump={goToPage}
                          isNight={isNight}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* === MIDDLE 4-COLUMN BROADSHEET ROW (Matching Screenshot Structure) === */}
        <div
          className={`py-4 border-b-2 ${boldRule} grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4`}
        >
          {/* Col 1 (Orange Kicker + Inset Portrait) */}
          <div className={`lg:col-span-2 lg:pr-3 lg:border-r ${colRule}`}>
            {edition.midRow[0] &&
              renderDenseStory(edition.midRow[0], {
                kicker: edition.midRow[0].categoryLabel,
                kickerColor: orangeText,
                showPhoto: Boolean(edition.midRow[0].imageUrl),
                photoAspect: 'aspect-square',
                headlineClass: 'text-[14.5px] leading-[1.26]',
                bodyLines: 'line-clamp-6',
                continuePage: 4,
                continueCol: 1,
              })}
          </div>

          {/* Col 2 (Wide Feature with Red-Square Bullets Box) */}
          <div className={`lg:col-span-4 lg:pr-3 lg:border-r ${colRule}`}>
            {midWideStory && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticle(midWideStory)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedArticle(midWideStory);
                  }
                }}
                className={`group cursor-pointer p-1.5 -m-1.5 ${hoverCard}`}
              >
                <h3 className={`font-serif text-xl sm:text-[23px] font-extrabold ${inkText} group-hover:text-[#0077C8] leading-[1.2] mb-2`}>
                  {midWideStory.headline}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-6">
                    <p className={`font-serif text-[11px] leading-[1.55] ${bodyText} text-justify line-clamp-7`}>
                      {renderByline(midWideStory)}
                      {midWideStory.body[0] || midWideStory.deck}
                    </p>
                  </div>
                  <div
                    className={`sm:col-span-6 p-2 border ${
                      isNight ? 'bg-[#1E293B]/60 border-[#334155]' : 'bg-[#FFF5F5] border-[#FECACA]'
                    }`}
                  >
                    <ul className="space-y-1.5 text-[10.5px] leading-[1.35]">
                      {midWideBullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span
                            aria-hidden="true"
                            className="inline-block w-1.5 h-1.5 mt-1.5 bg-[#C81E1E] shrink-0"
                          />
                          <span className={`font-bold ${inkText}`}>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <ContinuationMarker
                  pageNum={3}
                  columnNum={1}
                  onJump={goToPage}
                  isNight={isNight}
                />
              </div>
            )}
          </div>

          {/* Col 3 (Red Kicker + Photo) */}
          <div className={`lg:col-span-3 lg:pr-3 lg:border-r ${colRule}`}>
            {edition.midRow[2] &&
              renderDenseStory(edition.midRow[2], {
                kicker: edition.midRow[2].categoryLabel,
                kickerColor: redText,
                showPhoto: Boolean(edition.midRow[2].imageUrl),
                photoAspect: 'aspect-[4/3]',
                headlineClass: 'text-[16px] leading-[1.24]',
                bodyLines: 'line-clamp-4',
                continuePage: 4,
                continueCol: 2,
              })}
          </div>

          {/* Col 4 (Bold Headline + Highlight Bullets) */}
          <div className="lg:col-span-3">
            {midCol4Story && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticle(midCol4Story)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedArticle(midCol4Story);
                  }
                }}
                className={`group cursor-pointer p-1.5 -m-1.5 ${hoverCard}`}
              >
                <h3 className={`font-serif text-lg sm:text-[19px] font-extrabold ${inkText} group-hover:text-[#0077C8] leading-[1.22] mb-1.5`}>
                  {midCol4Story.headline}
                </h3>
                <div className={`p-2 mb-1.5 border ${colRule} ${isNight ? 'bg-[#0F172A]' : 'bg-[#F8FAFC]'}`}>
                  <div className={`text-[10.5px] font-bold ${redText} mb-1`}>
                    এক নজরে মূল পয়েন্ট
                  </div>
                  <ul className="space-y-1 text-[10px] leading-[1.32]">
                    {midCol4Bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span
                          aria-hidden="true"
                          className="inline-block w-1.5 h-1.5 mt-1 bg-[#C81E1E] shrink-0"
                        />
                        <span className={`font-semibold ${inkText}`}>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className={`font-serif text-[11px] leading-[1.52] ${bodyText} text-justify line-clamp-4`}>
                  {renderByline(midCol4Story)}
                  {midCol4Story.body[0] || midCol4Story.deck}
                </p>
                <ContinuationMarker
                  pageNum={2}
                  columnNum={2}
                  onJump={goToPage}
                  isNight={isNight}
                />
              </div>
            )}
          </div>
        </div>

        {/* === LOWER BROADSHEET ROW (Left Stacked Stories + Right Editorial Showcase Box) === */}
        <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Narrow Column (3 Cols) */}
          <div className={`lg:col-span-3 lg:pr-3 lg:border-r ${colRule} space-y-4 divide-y ${divideCol}`}>
            {edition.bottomLeft.map((art, idx) => (
              <div key={`${art.id}-${idx}`} className={idx > 0 ? 'pt-3' : ''}>
                {renderDenseStory(art, {
                  showPhoto: idx === 1 && Boolean(art.imageUrl),
                  photoAspect: 'aspect-[4/3]',
                  headlineClass: 'text-[16px] leading-[1.24]',
                  bodyLines: idx === 0 ? 'line-clamp-5' : 'line-clamp-4',
                  continuePage: idx === 0 ? 3 : 4,
                  continueCol: 3,
                })}
              </div>
            ))}
          </div>

          {/* Right Dramatic Editorial Showcase Panel (9 Cols — Genuine Newspaper Special Feature Box) */}
          <div className="lg:col-span-9 flex flex-col justify-between border-2 border-[#0F2744] overflow-hidden bg-[#0F2744] text-white">
            {edition.spotlight && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticle(edition.spotlight!)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedArticle(edition.spotlight!);
                  }
                }}
                className="relative flex-1 min-h-[210px] sm:min-h-[240px] cursor-pointer group overflow-hidden"
              >
                {edition.spotlight.imageUrl && (
                  <img
                    src={edition.spotlight.imageUrl}
                    alt={edition.spotlight.headline}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover absolute inset-0 group-hover:scale-[1.03] transition-transform duration-300"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#091A2E] via-[#091A2E]/70 to-[#091A2E]/25" />
                <div className="relative z-10 h-full p-5 sm:p-7 flex flex-col justify-end">
                  <div className="flex items-center gap-2 text-xs font-bold mb-2">
                    <span className="px-2 py-0.5 bg-[#C81E1E] text-white">
                      বিশেষ প্রতিবেদন
                    </span>
                    <span className="text-[#7DD3FC]">
                      {edition.spotlight.categoryLabel}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl lg:text-[26px] font-black leading-snug text-white headline-balance mb-1.5">
                    {edition.spotlight.headline}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-2 max-w-2xl">
                    {edition.spotlight.deck}
                  </p>
                </div>
              </div>
            )}

            {/* Quick Edition Page Directory Strip */}
            <div className="bg-white text-[#111111] p-3 border-t-4 border-[#C81E1E]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {EPAPER_PAGES.map((pg) => (
                  <button
                    key={pg.pageNumber}
                    type="button"
                    onClick={() => goToPage(pg.pageNumber)}
                    className="p-2 border border-[#CBD5E1] hover:border-[#0077C8] hover:bg-[#F0F9FF] transition-colors cursor-pointer"
                  >
                    <span className="block text-[10px] font-bold text-[#0077C8]">
                      পৃষ্ঠা {toBengaliDigits(pg.pageNumber)}
                    </span>
                    <span className="block font-serif text-xs font-extrabold text-[#111111]">
                      {pg.title}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#475569]">
                <span>
                  সম্পাদক: রাসেল সিকদার · প্রকাশক: গনকথা মিডিয়া লিমিটেড · ২৪ কারওয়ান বাজার, ঢাকা
                </span>
                <span className="font-bold text-[#0077C8]">www.gonokotha.com</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Page 2 — দেশ ও রাজনীতি
  const renderPage2 = () => (
    <div>
      {renderInnerHeader(EPAPER_PAGES[1])}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 pb-5 border-b-2 ${boldRule}`}>
        <div className={`lg:col-span-7 lg:pr-4 lg:border-r ${colRule}`}>
          {edition.page2[0] &&
            renderDenseStory(edition.page2[0], {
              kicker: edition.page2[0].categoryLabel,
              kickerColor: redText,
              showPhoto: Boolean(edition.page2[0].imageUrl),
              photoAspect: 'aspect-[16/9]',
              headlineClass: 'text-2xl sm:text-3xl leading-[1.2]',
              bodyLines: '',
              showBullets: true,
            })}
        </div>
        <div className={`lg:col-span-5 space-y-4 divide-y ${divideCol}`}>
          {edition.page2.slice(1, 3).map((art, i) => (
            <div key={art.id} className={i > 0 ? 'pt-3' : ''}>
              {renderDenseStory(art, {
                kicker: art.categoryLabel,
                kickerColor: orangeText,
                showPhoto: i === 0 && Boolean(art.imageUrl),
                headlineClass: 'text-lg leading-[1.26]',
                bodyLines: 'line-clamp-5',
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="pt-4">
        <div className={`text-xs font-extrabold ${skyText} pb-1.5 mb-3 border-b ${colRule}`}>
          সারা দেশের আরও সংবাদ
        </div>
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x ${divideCol}`}>
          {articles.slice(0, 3).map((art, i) => (
            <div key={art.id} className={i > 0 ? 'md:pl-4' : ''}>
              {renderDenseStory(art, {
                kicker: art.categoryLabel,
                kickerColor: skyText,
                showPhoto: false,
                headlineClass: 'text-[15px] leading-[1.28]',
                bodyLines: 'line-clamp-4',
                compact: true,
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // Page 3 — অর্থনীতি, আন্তর্জাতিক ও প্রযুক্তি
  const renderPage3 = () => (
    <div>
      {renderInnerHeader(EPAPER_PAGES[2])}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 pb-5 border-b-2 ${boldRule}`}>
        <div className={`lg:col-span-8 lg:pr-4 lg:border-r ${colRule}`}>
          {edition.page3[0] &&
            renderDenseStory(edition.page3[0], {
              kicker: edition.page3[0].categoryLabel,
              kickerColor: skyText,
              showPhoto: Boolean(edition.page3[0].imageUrl),
              photoAspect: 'aspect-[16/9]',
              headlineClass: 'text-2xl sm:text-3xl leading-[1.2]',
              bodyLines: '',
              showBullets: true,
            })}
        </div>
        <div className={`lg:col-span-4 space-y-4 divide-y ${divideCol}`}>
          {edition.page3.slice(1, 3).map((art, i) => (
            <div key={art.id} className={i > 0 ? 'pt-3' : ''}>
              {renderDenseStory(art, {
                kicker: art.categoryLabel,
                kickerColor: orangeText,
                showPhoto: i === 0 && Boolean(art.imageUrl),
                headlineClass: 'text-[16px] leading-[1.26]',
                bodyLines: 'line-clamp-5',
              })}
            </div>
          ))}
        </div>
      </div>
      <div className={`pt-4 grid grid-cols-1 md:grid-cols-2 gap-5 md:divide-x ${divideCol}`}>
        {edition.page3.slice(2, 4).map((art, i) => (
          <div key={art.id} className={i > 0 ? 'md:pl-5' : ''}>
            {renderDenseStory(art, {
              kicker: art.categoryLabel,
              kickerColor: redText,
              showPhoto: Boolean(art.imageUrl),
              headlineClass: 'text-lg leading-[1.26]',
              bodyLines: 'line-clamp-4',
            })}
          </div>
        ))}
      </div>
    </div>
  );

  // Page 4 — শেষ পাতা (সম্পাদকীয়, খেলা ও সংস্কৃতি)
  const renderPage4 = () => (
    <div>
      {renderInnerHeader(EPAPER_PAGES[3])}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 pb-5 border-b-2 ${boldRule}`}>
        <div className="lg:col-span-5 space-y-4">
          {edition.page4Opinion.slice(0, 2).map((op) => (
            <div
              key={op.id}
              className={`p-4 border ${
                isNight ? 'bg-[#1E293B]/60 border-[#334155]' : 'bg-[#F0F9FF] border-[#7DD3FC]'
              }`}
            >
              {renderDenseStory(op, {
                kicker: 'সম্পাদকীয় ও মতামত',
                kickerColor: skyText,
                showPhoto: false,
                headlineClass: 'text-lg sm:text-xl leading-[1.28]',
                bodyLines: 'line-clamp-6',
              })}
            </div>
          ))}
        </div>

        <div className={`lg:col-span-7 lg:pl-4 lg:border-l ${colRule} space-y-5 divide-y ${divideCol}`}>
          {edition.page4Sports[0] && (
            <div>
              <div className={`text-xs font-extrabold ${redText} pb-1 mb-2 border-b ${boldRule}`}>
                খেলাধুলা
              </div>
              {renderDenseStory(edition.page4Sports[0], {
                showPhoto: Boolean(edition.page4Sports[0].imageUrl),
                photoAspect: 'aspect-[16/9]',
                headlineClass: 'text-xl leading-[1.25]',
                bodyLines: 'line-clamp-4',
              })}
            </div>
          )}

          {edition.page4Culture[0] && (
            <div className="pt-4">
              <div className={`text-xs font-extrabold ${orangeText} pb-1 mb-2 border-b ${boldRule}`}>
                সাহিত্য ও সংস্কৃতি
              </div>
              {renderDenseStory(edition.page4Culture[0], {
                showPhoto: Boolean(edition.page4Culture[0].imageUrl),
                photoAspect: 'aspect-[16/9]',
                headlineClass: 'text-xl leading-[1.25]',
                bodyLines: 'line-clamp-4',
              })}
            </div>
          )}
        </div>
      </div>

      <footer className={`mt-4 pt-3 border-t ${colRule} flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] ${mutedText}`}>
        <div>
          <p className={`font-bold ${inkText}`}>গনকথা.কম · দৈনিক ডিজিটাল ই-পেপার</p>
          <p>সম্পাদক: রাসেল সিকদার · প্রকাশক: গনকথা মিডিয়া লিমিটেড · ২৪ কারওয়ান বাজার, ঢাকা-১২১৫</p>
        </div>
        <div className="sm:text-right">
          <p>ইমেইল: news@gonokotha.com</p>
          <p>© {formatBengaliYear(editionDate)} গনকথা.কম — সর্বস্বত্ব সংরক্ষিত</p>
        </div>
      </footer>
    </div>
  );

  return (
    <div
      ref={viewerContainerRef}
      className={`py-6 pb-20 ${
        isFullscreen ? 'fixed inset-0 z-50 overflow-y-auto px-4 bg-[#E2E8F0] dark:bg-[#0D0E10]' : ''
      }`}
    >
      {/* Top E-Paper Control Toolbar */}
      <div className="no-print mb-6 p-3.5 bg-[#FAF8F3] dark:bg-[#1A1917] border-2 border-[#111110] dark:border-[#3A3730] rounded-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#111110] dark:text-[#F2F0EB] hover:text-[#0077C8] dark:hover:text-[#60A5FA] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>মূল সাইটে ফিরুন</span>
            </button>
            <span className="text-[#CBD5E1] dark:text-[#3A3730]" aria-hidden="true">
              |
            </span>
            <h2 className="font-serif text-base sm:text-lg font-bold text-[#111110] dark:text-[#F2F0EB] truncate">
              গনকথা ই-পেপার
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="সংস্করণের তারিখ বাছাই করুন"
              value={activeIso}
              onChange={(e) => {
                const match = editionOptions.find((opt) => opt.iso === e.target.value);
                if (match) setEditionDate(match.date);
              }}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#121211] border border-[#CBD5E1] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB] cursor-pointer"
            >
              {editionOptions.map((opt) => (
                <option key={opt.iso} value={opt.iso}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="hidden sm:inline-flex items-center border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#121211] rounded-sm">
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_STEPS.indexOf(zoomPercent);
                  if (idx > 0) setZoomPercent(ZOOM_STEPS[idx - 1]);
                }}
                disabled={zoomPercent <= ZOOM_STEPS[0]}
                aria-label="ছোট করুন"
                className="p-1.5 text-[#111110] dark:text-[#F2F0EB] hover:bg-[#F1F5F9] dark:hover:bg-[#262420] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                className="px-2 text-[11px] font-semibold tabular-nums text-[#111110] dark:text-[#F2F0EB] border-x border-[#CBD5E1] dark:border-[#3A3730] cursor-pointer"
              >
                {toBengaliDigits(zoomPercent)}%
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = ZOOM_STEPS.indexOf(zoomPercent);
                  if (idx >= 0 && idx < ZOOM_STEPS.length - 1) setZoomPercent(ZOOM_STEPS[idx + 1]);
                }}
                disabled={zoomPercent >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                aria-label="বড় করুন"
                className="p-1.5 text-[#111110] dark:text-[#F2F0EB] hover:bg-[#F1F5F9] dark:hover:bg-[#262420] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPaperTheme((t) => (t === 'print' ? 'night' : 'print'))}
              className="px-2.5 py-1.5 text-xs font-medium border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#121211] hover:bg-[#F1F5F9] dark:hover:bg-[#262420] text-[#111110] dark:text-[#F2F0EB] rounded-sm cursor-pointer whitespace-nowrap"
            >
              {paperTheme === 'print' ? 'রাতের ছাপা' : 'সাদা কাগজ'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0077C8] hover:bg-[#005B9A] text-white rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট / PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'পূর্ণ পর্দা বন্ধ করুন' : 'পূর্ণ পর্দায় দেখুন'}
              className="hidden md:inline-flex items-center p-1.5 border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#121211] hover:bg-[#F1F5F9] dark:hover:bg-[#262420] text-[#111110] dark:text-[#F2F0EB] rounded-sm cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Page Switcher Tabs */}
        <div className="pt-2.5 border-t border-[#DDD8CC] dark:border-[#2C2A25] flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E2E8F0] dark:bg-[#262420] rounded-sm"
            role="tablist"
            aria-label="ই-পেপার পাতা নির্বাচন"
          >
            {EPAPER_PAGES.map((p) => {
              const active = currentPage === p.pageNumber;
              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goToPage(p.pageNumber)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0077C8] text-white'
                      : 'text-[#334155] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
                  }`}
                >
                  পৃষ্ঠা {toBengaliDigits(p.pageNumber)} · {p.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#121211] text-[#111110] dark:text-[#F2F0EB] rounded-sm disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>আগের পাতা</span>
            </button>
            <button
              type="button"
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= 4}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBD5E1] dark:border-[#3A3730] bg-white dark:bg-[#121211] text-[#111110] dark:text-[#F2F0EB] rounded-sm disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <span>পরের পাতা</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {zoomPercent !== 100 && (
              <button
                type="button"
                onClick={() => setZoomPercent(100)}
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#0077C8] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ফিট</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Reading Desk */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 2 Cols: Mini Thumbnail Rail */}
        <aside
          aria-label="ই-পেপার পাতার সূচি"
          className="hidden xl:flex xl:col-span-2 flex-col gap-3 sticky top-20 no-print"
        >
          <span className="text-xs font-bold text-[#475569] dark:text-[#A8A29E] pb-1.5 border-b border-[#CBD5E1] dark:border-[#3A3730]">
            সব পাতা ({toBengaliDigits(4)})
          </span>
          {EPAPER_PAGES.map((p) => {
            const active = currentPage === p.pageNumber;
            return (
              <button
                key={p.pageNumber}
                type="button"
                onClick={() => goToPage(p.pageNumber)}
                className={`p-2.5 text-left rounded-sm border transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#1E293B] border-2 border-[#0077C8]'
                    : 'bg-[#F1F5F9] dark:bg-[#1B1A17] border-[#CBD5E1] dark:border-[#2C2A25] hover:border-[#0077C8]'
                }`}
              >
                <div className="aspect-[3/4] mb-2 p-1.5 bg-white dark:bg-[#121211] border border-[#94A3B8]/50 flex flex-col gap-1">
                  <div className="h-2 bg-[#111111] dark:bg-[#F2F0EB] w-full" />
                  {p.pageNumber === 1 && (
                    <div className="grid grid-cols-3 gap-0.5">
                      <div className="h-1.5 bg-[#EA580C]" />
                      <div className="h-1.5 bg-[#7DD3FC]" />
                      <div className="h-1.5 bg-[#FDE68A]" />
                    </div>
                  )}
                  <div className="flex-1 grid grid-cols-4 gap-0.5 mt-0.5">
                    <div className="bg-[#CBD5E1] dark:bg-[#334155]" />
                    <div className="col-span-2 bg-[#E2E8F0] dark:bg-[#262420]" />
                    <div className="bg-[#BAE6FD] dark:bg-[#1E3A8A]" />
                  </div>
                  <div className="h-3 grid grid-cols-4 gap-0.5">
                    <div className="bg-[#CBD5E1] dark:bg-[#334155]" />
                    <div className="col-span-3 bg-[#0F2744]" />
                  </div>
                </div>
                <div className="text-[11px] font-bold text-[#111110] dark:text-[#F2F0EB]">
                  পৃষ্ঠা {toBengaliDigits(p.pageNumber)}
                </div>
                <div className="text-[10px] text-[#475569] dark:text-[#A8A29E] truncate">
                  {p.title}
                </div>
              </button>
            );
          })}
        </aside>

        {/* Right 10 Cols: Crisp Printed Sheet */}
        <div className="xl:col-span-10 overflow-x-auto">
          <div className="p-3 sm:p-5 bg-[#E2E8F0] dark:bg-[#0D0E10] rounded-sm border border-[#CBD5E1] dark:border-[#2C2A25]">
            <p className="no-print text-center text-[11px] text-[#475569] dark:text-[#A8A29E] mb-3">
              যেকোনো সংবাদের ওপর ক্লিক করে বড় ক্লিপিং আকারে পড়ুন · বর্তমান পাতা: {toBengaliDigits(currentPage)}/{toBengaliDigits(4)} ({activePageMeta.title})
            </p>

            <div
              ref={sheetRef}
              className="epaper-print-sheet mx-auto transition-transform origin-top"
              style={{
                width: zoomPercent === 100 ? '100%' : `${zoomPercent}%`,
                maxWidth: zoomPercent > 100 ? 'none' : '1100px',
              }}
            >
              <div
                className={`p-4 sm:p-6 lg:p-8 lg:pl-10 shadow-xl border ${
                  isNight ? 'border-[#334155]' : 'border-[#94A3B8]'
                } ${paperBg}`}
              >
                {currentPage === 1 && renderPage1()}
                {currentPage === 2 && renderPage2()}
                {currentPage === 3 && renderPage3()}
                {currentPage === 4 && renderPage4()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Article Clipping Modal */}
      {selectedArticle && (
        <ClippingModal
          article={selectedArticle}
          isBookmarked={bookmarks.includes(selectedArticle.id)}
          onToggleBookmark={onToggleBookmark}
          onOpenFullArticle={onOpenFullArticle}
          onClose={() => setSelectedArticle(null)}
          hasPrev={selectedArticleIndex > 0}
          hasNext={selectedArticleIndex >= 0 && selectedArticleIndex < articles.length - 1}
          onPrev={() => {
            if (selectedArticleIndex > 0) {
              setSelectedArticle(articles[selectedArticleIndex - 1]);
            }
          }}
          onNext={() => {
            if (selectedArticleIndex >= 0 && selectedArticleIndex < articles.length - 1) {
              setSelectedArticle(articles[selectedArticleIndex + 1]);
            }
          }}
        />
      )}
    </div>
  );
};
