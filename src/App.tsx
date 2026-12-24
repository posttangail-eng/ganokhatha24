import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  Bookmark,
  Camera,
  FileText,
  Moon,
  Newspaper,
  PenSquare,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { ArticleReader } from './components/ArticleReader';
import { EPaperViewer } from './components/EPaperViewer';
import { GonokothaLogo } from './components/GonokothaLogo';
import { NewsImage } from './components/NewsImage';
import { NewsletterModal } from './components/NewsletterModal';
import { ReaderPoll } from './components/ReaderPoll';
import { CATEGORIES, INITIAL_POLL, NEWS_ARTICLES } from './data/newsData';
import { auth } from './firebase';
import { checkIsAdminUser, fetchPublishedArticles } from './services/newsService';
import { CategoryId, NewsArticle } from './types/news';
import {
  formatBanglaCalendarDate,
  formatBengaliDayAndDate,
  formatBengaliYear,
  toBengaliDigits,
} from './utils/bengaliDate';

const BENGALI_INDEX = ['০১', '০২', '০৩', '০৪', '০৫'];

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState<boolean>(() => {
    try {
      return window.location.hash === '#admin';
    } catch {
      return false;
    }
  });
  const [showEPaper, setShowEPaper] = useState<boolean>(() => {
    try {
      return window.location.hash.startsWith('#epaper');
    } catch {
      return false;
    }
  });
  const [epaperInitialPage, setEpaperInitialPage] = useState<number>(() => {
    try {
      const m = /^#epaper-(\d+)$/.exec(window.location.hash);
      return m ? Math.min(4, Math.max(1, Number(m[1]))) : 1;
    } catch {
      return 1;
    }
  });
  const [isNewsletterOpen, setIsNewsletterOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [firestoreArticles, setFirestoreArticles] = useState<NewsArticle[]>([]);
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadLiveArticles = useCallback(async () => {
    try {
      const live = await fetchPublishedArticles();
      setFirestoreArticles(live);
    } catch {
      // Fall back silently to starter news catalog if offline
    }
  }, []);

  useEffect(() => {
    void loadLiveArticles();
  }, [loadLiveArticles]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const adminStatus = await checkIsAdminUser(user);
        setIsAdmin(adminStatus);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gonokotha_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('gonokotha_bookmarks');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('gonokotha_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem('gonokotha_bookmarks', JSON.stringify(bookmarks));
    } catch {
      // Ignore storage error
    }
  }, [bookmarks]);

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openArticle = (article: NewsArticle) => {
    setShowAdminPanel(false);
    setShowEPaper(false);
    setActiveArticle(article);
    window.location.hash = `article-${article.slug}`;
  };

  const openEPaper = (page = 1) => {
    setShowAdminPanel(false);
    setActiveArticle(null);
    setShowSavedOnly(false);
    setEpaperInitialPage(page);
    setShowEPaper(true);
    window.location.hash = `epaper-${page}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetToFrontPage = (category: CategoryId = 'all') => {
    setActiveArticle(null);
    setShowAdminPanel(false);
    setShowEPaper(false);
    setShowSavedOnly(false);
    setSelectedCategory(category);
    window.history.replaceState(null, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const allArticles = useMemo(() => {
    const seen = new Set(firestoreArticles.map((a) => a.id));
    const fallback = NEWS_ARTICLES.filter((a) => !seen.has(a.id));
    return [...firestoreArticles, ...fallback];
  }, [firestoreArticles]);

  const tickerStories = useMemo(() => {
    const breaking = allArticles.filter((a) => a.isBreaking);
    const others = allArticles.filter((a) => !a.isBreaking);
    return [...breaking, ...others].slice(0, 6);
  }, [allArticles]);

  const leadArticle = useMemo(
    () => allArticles.find((a) => a.tier === 'lead') ?? allArticles[0],
    [allArticles]
  );

  // Build deterministic Prothom Alo front-page slot allocations without repeating stories
  const frontPageSlots = useMemo(() => {
    const used = new Set<string>();
    const pick = (items: NewsArticle[], count: number): NewsArticle[] => {
      const out: NewsArticle[] = [];
      for (const item of items) {
        if (out.length >= count) break;
        if (!used.has(item.id)) {
          used.add(item.id);
          out.push(item);
        }
      }
      return out;
    };

    if (leadArticle) used.add(leadArticle.id);

    const withImage = allArticles.filter((a) => Boolean(a.imageUrl));
    const featured = allArticles.filter((a) => a.tier === 'featured');
    const opinions = allArticles.filter((a) => a.category === 'opinion');

    // Row 2: Compact 2-column horizontal pair (text left, photo right)
    const compactPair = pick([...featured, ...withImage], 2);

    // Row 3: 2 crisp text-only breaking/headline rows
    const nonOpinionRest = allArticles.filter((a) => a.category !== 'opinion');
    const headlineRows = pick([...nonOpinionRest, ...allArticles], 2);

    // Row 4: 2-column opinion/column pair with red author kicker
    const opinionPair = pick([...opinions, ...withImage], 2);

    // Row 5: 2-column large visual photo cards
    const visualPair = pick([...withImage, ...allArticles], 2);

    // Remaining stories flow cleanly underneath
    const remaining = allArticles.filter((a) => !used.has(a.id));

    return {
      compactPair,
      headlineRows,
      opinionPair,
      visualPair,
      remaining,
    };
  }, [allArticles, leadArticle]);

  // Top header 2 compact teaser items (mirrors the Prothom Alo top row beside the logo)
  const headerTeasers = useMemo(() => {
    const preferred = allArticles.filter(
      (a) => a.id !== leadArticle?.id && Boolean(a.imageUrl)
    );
    return (preferred.length >= 2 ? preferred : allArticles).slice(0, 2);
  }, [allArticles, leadArticle]);

  const mostReadArticles = useMemo(
    () =>
      [...allArticles]
        .sort((a, b) => b.readCount - a.readCount)
        .slice(0, 5),
    [allArticles]
  );

  const filteredStream = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allArticles.filter((article) => {
      if (showSavedOnly && !bookmarks.includes(article.id)) {
        return false;
      }
      if (selectedCategory !== 'all' && article.category !== selectedCategory) {
        return false;
      }
      if (query) {
        const haystack =
          `${article.headline} ${article.deck} ${article.author} ${article.categoryLabel}`.toLowerCase();
        return haystack.includes(query);
      }
      return true;
    });
  }, [allArticles, selectedCategory, searchQuery, showSavedOnly, bookmarks]);

  const relatedForReader = useMemo(() => {
    if (!activeArticle) return [];
    const sameCategory = allArticles.filter(
      (a) => a.id !== activeArticle.id && a.category === activeArticle.category
    );
    const others = allArticles.filter(
      (a) => a.id !== activeArticle.id && a.category !== activeArticle.category
    );
    return [...sameCategory, ...others].slice(0, 4);
  }, [activeArticle, allArticles]);

  const isDefaultFrontPage =
    !activeArticle &&
    !showAdminPanel &&
    !showEPaper &&
    selectedCategory === 'all' &&
    !searchQuery.trim() &&
    !showSavedOnly;

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#121212] dark:bg-[#121211] dark:text-[#F2F0EB]">
      {/* Row 1: Classic Two-Zone Top Masthead (Logo Left + 2 Compact Teaser Stories Right) */}
      <div className="no-print bg-white dark:bg-[#161513] border-b border-[#E5E7EB] dark:border-[#2C2A25]">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => resetToFrontPage('all')}
            className="text-left shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#121212]"
            aria-label="গনকথা.কম প্রচ্ছদ"
          >
            <GonokothaLogo size="md" variant="default" />
          </button>

          {/* Two compact horizontal news teasers beside logo (Prothom Alo masthead signature) */}
          <div className="hidden md:flex items-center divide-x divide-[#E5E7EB] dark:divide-[#2C2A25] min-w-0 flex-1 justify-end">
            {headerTeasers.map((teaser, idx) => (
              <button
                key={teaser.id}
                type="button"
                onClick={() => openArticle(teaser)}
                className="flex items-center gap-3 px-4 lg:px-5 first:pl-0 last:pr-0 text-left group cursor-pointer max-w-[330px]"
              >
                <div className="w-[74px] h-[50px] shrink-0 overflow-hidden bg-[#F3F4F6] dark:bg-[#1F1E1B]">
                  <NewsImage
                    src={teaser.imageUrl}
                    alt={teaser.headline}
                    aspectClass="w-full h-full"
                  />
                </div>
                <p className="text-[13px] leading-[1.35] font-medium text-[#121212] dark:text-[#E7E4DC] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] line-clamp-2 transition-colors">
                  {idx === 0 ? (
                    <Camera className="w-3.5 h-3.5 inline-block text-[#D90429] dark:text-[#F87171] mr-1 -mt-0.5 shrink-0" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 inline-block text-[#D90429] dark:text-[#F87171] mr-1 -mt-0.5 shrink-0" />
                  )}
                  {teaser.headline}
                </p>
              </button>
            ))}
          </div>

          {/* Mobile quick actions in top row */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openEPaper(1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#E5E7EB] dark:border-[#3A3730] text-[#121212] dark:text-[#F2F0EB] hover:border-[#D90429] hover:text-[#D90429] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Newspaper className="w-3.5 h-3.5 text-[#D90429] dark:text-[#F87171]" />
              <span>ই-পেপার</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'দিনের পড়া মোড' : 'রাতের পড়া মোড'}
              className="p-1.5 border border-[#E5E7EB] dark:border-[#3A3730] text-[#121212] dark:text-[#F2F0EB] cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Sticky Compact Category Navigation Strip with Right-Docked খুঁজুন Button */}
      <header className="no-print sticky top-0 z-40 bg-white dark:bg-[#161513] border-b border-[#E5E7EB] dark:border-[#2C2A25]">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 flex items-stretch justify-between">
          <nav
            aria-label="সংবাদ বিভাগ"
            className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar flex-1 min-w-0 pr-3"
          >
            {CATEGORIES.map((cat) => {
              const isActive =
                !activeArticle &&
                !showEPaper &&
                !showAdminPanel &&
                !showSavedOnly &&
                selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => resetToFrontPage(cat.id)}
                  className={`py-3 text-[15px] whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#D90429] dark:border-[#F87171] text-[#121212] dark:text-white font-bold'
                      : 'border-transparent text-[#222222] dark:text-[#D6D3CD] font-medium hover:text-[#D90429] dark:hover:text-[#FCA5A5]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => openEPaper(1)}
              className={`hidden sm:inline-flex items-center gap-1 py-3 text-[15px] whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                showEPaper
                  ? 'border-[#D90429] dark:border-[#F87171] text-[#D90429] dark:text-[#FCA5A5] font-bold'
                  : 'border-transparent text-[#D90429] dark:text-[#F87171] font-semibold hover:text-[#991B1B]'
              }`}
            >
              <span>ই-পেপার</span>
            </button>
          </nav>

          {/* Right-docked Search Button matching Prothom Alo layout */}
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="খুঁজুন"
            className="flex items-center gap-1.5 pl-4 pr-1 border-l border-[#E5E7EB] dark:border-[#2C2A25] text-[15px] font-medium text-[#121212] dark:text-[#F2F0EB] hover:text-[#0066CC] dark:hover:text-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Search className="w-[18px] h-[18px]" />
            <span className="hidden sm:inline">খুঁজুন</span>
          </button>
        </div>

        {/* Expandable Clean Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#E5E7EB] dark:border-[#2C2A25] bg-[#F8FAFC] dark:bg-[#1B1A17]">
            <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-3">
              <Search className="w-4 h-4 text-[#6B7280] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setActiveArticle(null);
                  setShowEPaper(false);
                  setSearchQuery(e.target.value);
                }}
                placeholder="শিরোনাম, বিষয় বা প্রতিবেদকের নাম লিখুন..."
                autoFocus
                className="flex-1 bg-transparent text-sm text-[#121212] dark:text-[#F2F0EB] placeholder:text-[#6B7280] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-[#6B7280] hover:text-[#121212] dark:hover:text-white cursor-pointer"
                >
                  মুছুন
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                aria-label="অনুসন্ধান বন্ধ করুন"
                className="p-1 text-[#6B7280] hover:text-[#121212] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-6">
        {/* Slim Editorial Utility Ribbon (Date + Saved, Admin, Subscribe, Dark Mode) */}
        <div className="no-print py-2 border-b border-[#E5E7EB] dark:border-[#2C2A25] flex flex-wrap items-center justify-between gap-2 text-xs text-[#555555] dark:text-[#A8A29E]">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-medium text-[#121212] dark:text-[#F2F0EB]">
              {formatBengaliDayAndDate(currentTime)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatBanglaCalendarDate(currentTime)}</span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">ঢাকা সংস্করণ</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setActiveArticle(null);
                setShowEPaper(false);
                setShowSavedOnly((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showSavedOnly && !activeArticle && !showEPaper
                  ? 'text-[#D90429] dark:text-[#F87171] font-semibold'
                  : 'text-[#374151] dark:text-[#D6D3CD] hover:text-[#121212] dark:hover:text-white'
              }`}
            >
              <Bookmark
                className="w-3.5 h-3.5"
                fill={showSavedOnly ? 'currentColor' : 'none'}
              />
              <span className="tabular-nums">
                সংরক্ষিত ({toBengaliDigits(bookmarks.length)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveArticle(null);
                setShowEPaper(false);
                setShowAdminPanel((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAdminPanel
                  ? 'text-[#D90429] dark:text-[#F87171] font-semibold'
                  : 'text-[#374151] dark:text-[#D6D3CD] hover:text-[#121212] dark:hover:text-white'
              }`}
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>এডমিন পোস্ট</span>
            </button>

            <button
              type="button"
              onClick={() => setIsNewsletterOpen(true)}
              className="text-[#0066CC] dark:text-[#60A5FA] font-semibold hover:underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              সাবস্ক্রাইব
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'দিনের পড়া মোড' : 'রাতের পড়া মোড'}
              className="hidden md:inline-flex items-center gap-1 text-[#374151] dark:text-[#D6D3CD] hover:text-[#121212] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>দিন</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>রাত</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showAdminPanel ? (
          <AdminPanel
            user={currentUser}
            authReady={authReady}
            isAdmin={isAdmin}
            onBack={() => setShowAdminPanel(false)}
            onArticlesChanged={loadLiveArticles}
          />
        ) : showEPaper ? (
          <EPaperViewer
            articles={allArticles}
            bookmarks={bookmarks}
            onToggleBookmark={toggleBookmark}
            onOpenFullArticle={openArticle}
            onBack={() => resetToFrontPage('all')}
            initialPage={epaperInitialPage}
            currentTime={currentTime}
          />
        ) : activeArticle ? (
          <div className="pt-4">
            <ArticleReader
              article={activeArticle}
              relatedArticles={relatedForReader}
              isBookmarked={bookmarks.includes(activeArticle.id)}
              onToggleBookmark={toggleBookmark}
              onBack={() => {
                setActiveArticle(null);
                window.history.replaceState(null, '', window.location.pathname);
              }}
              onSelectArticle={openArticle}
            />
          </div>
        ) : (
          <div className="pb-16">
            {/* Subtle Compact Breaking Ticker */}
            {tickerStories.length > 0 && (
              <div className="py-2 border-b border-[#E5E7EB] dark:border-[#2C2A25] flex items-center gap-3">
                <span className="px-2 py-0.5 bg-[#D90429] text-white text-[11px] font-bold whitespace-nowrap shrink-0">
                  শিরোনাম
                </span>
                <div
                  className="headline-marquee-container relative flex-1 overflow-hidden"
                  aria-label="সর্বশেষ শিরোনাম"
                >
                  <div className="animate-headline-marquee text-xs sm:text-[13px] whitespace-nowrap">
                    {[0, 1].map((dupIdx) => (
                      <div
                        key={dupIdx}
                        aria-hidden={dupIdx === 1}
                        className="flex items-center gap-4 pr-4 shrink-0"
                      >
                        {tickerStories.map((item) => (
                          <React.Fragment key={`${dupIdx}-${item.id}`}>
                            <button
                              type="button"
                              tabIndex={dupIdx === 1 ? -1 : 0}
                              onClick={() => openArticle(item)}
                              className="text-[#121212] dark:text-[#E7E4DC] hover:text-[#D90429] dark:hover:text-[#FCA5A5] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {item.headline}
                            </button>
                            <span
                              className="text-[#D90429] dark:text-[#F87171] font-bold select-none"
                              aria-hidden="true"
                            >
                              •
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Main Prothom Alo 2-Zone Editorial Grid (9-col Front Page + 3-col Right Rail) */}
            <div className="pt-5 grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-0">
              <div className="lg:col-span-9 lg:pr-6 lg:border-r lg:border-[#E5E7EB] dark:lg:border-[#2C2A25]">
                {isDefaultFrontPage ? (
                  <>
                    {/* TIER 1: Lead Story Split (Photo Left + Caption | Headline, Deck & Timestamp Right) */}
                    {leadArticle && (
                      <section
                        aria-labelledby="lead-story-heading"
                        className="pb-6 border-b border-[#E5E7EB] dark:border-[#2C2A25]"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                          <figure className="sm:col-span-7">
                            <button
                              type="button"
                              onClick={() => openArticle(leadArticle)}
                              className="block w-full text-left group cursor-pointer"
                            >
                              <NewsImage
                                key={leadArticle.id}
                                src={leadArticle.imageUrl}
                                alt={leadArticle.headline}
                                aspectClass="aspect-[16/10]"
                              />
                            </button>
                            {leadArticle.imageCaption && (
                              <figcaption className="mt-2 text-xs leading-snug text-[#6B7280] dark:text-[#9CA3AF]">
                                {leadArticle.imageCaption}
                              </figcaption>
                            )}
                          </figure>

                          <div className="sm:col-span-5 flex flex-col">
                            <button
                              type="button"
                              onClick={() => openArticle(leadArticle)}
                              className="text-left group cursor-pointer"
                            >
                              <h1
                                id="lead-story-heading"
                                className="font-serif text-[26px] sm:text-[28px] lg:text-[31px] font-bold leading-[1.28] text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors headline-balance mb-3"
                              >
                                {leadArticle.headline}
                              </h1>
                            </button>

                            <p className="text-[15px] leading-[1.6] text-[#4B5563] dark:text-[#D6D3CD] line-clamp-4 mb-3.5">
                              {leadArticle.deck}
                            </p>

                            <div className="flex items-center justify-between gap-3 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                              <span>{leadArticle.publishedAt}</span>
                              <button
                                type="button"
                                onClick={() => toggleBookmark(leadArticle.id)}
                                aria-label="সংবাদ সংরক্ষণ করুন"
                                className={`p-1 transition-colors cursor-pointer ${
                                  bookmarks.includes(leadArticle.id)
                                    ? 'text-[#D90429] dark:text-[#F87171]'
                                    : 'hover:text-[#121212] dark:hover:text-white'
                                }`}
                              >
                                <Bookmark
                                  className="w-4 h-4"
                                  fill={
                                    bookmarks.includes(leadArticle.id)
                                      ? 'currentColor'
                                      : 'none'
                                  }
                                />
                              </button>
                            </div>
                          </div>
                        </div>
                      </section>
                    )}

                    {/* TIER 2: 2-Column Compact Horizontal Pair (Text Left | Thumbnail Right, 2nd Blue Accent) */}
                    {frontPageSlots.compactPair.length > 0 && (
                      <section
                        aria-label="শীর্ষ সংবাদ"
                        className="py-5 border-b border-[#E5E7EB] dark:border-[#2C2A25] grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] dark:divide-[#2C2A25]"
                      >
                        {frontPageSlots.compactPair.map((article, idx) => (
                          <article
                            key={article.id}
                            className={`flex items-start justify-between gap-4 group ${
                              idx === 0
                                ? 'pb-4 sm:pb-0 sm:pr-5'
                                : 'pt-4 sm:pt-0 sm:pl-5'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="text-left cursor-pointer block"
                              >
                                <h2
                                  className={`font-serif text-[18px] sm:text-[19px] font-bold leading-[1.35] transition-colors mb-2 ${
                                    idx === 1
                                      ? 'text-[#0066CC] dark:text-[#60A5FA] group-hover:underline underline-offset-2'
                                      : 'text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA]'
                                  }`}
                                >
                                  {idx === 1 && (
                                    <span className="font-bold">
                                      {article.categoryLabel}{' '}
                                      <span className="mx-0.5">•</span>{' '}
                                    </span>
                                  )}
                                  {article.headline}
                                </h2>
                              </button>
                              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                {article.publishedAt}
                              </div>
                            </div>

                            {article.imageUrl && (
                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="w-[108px] sm:w-[120px] shrink-0 cursor-pointer"
                              >
                                <NewsImage
                                  src={article.imageUrl}
                                  alt={article.headline}
                                  aspectClass="aspect-[4/3]"
                                />
                              </button>
                            )}
                          </article>
                        ))}
                      </section>
                    )}

                    {/* TIER 3: Compact Text-Only Headline Rows */}
                    {frontPageSlots.headlineRows.length > 0 && (
                      <section
                        aria-label="গুরুত্বপূর্ণ শিরোনাম"
                        className="divide-y divide-[#E5E7EB] dark:divide-[#2C2A25] border-b border-[#E5E7EB] dark:border-[#2C2A25]"
                      >
                        {frontPageSlots.headlineRows.map((article) => (
                          <article key={article.id} className="py-3.5">
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              className="w-full text-left flex items-baseline justify-between gap-4 group cursor-pointer"
                            >
                              <h2 className="font-serif text-[17px] sm:text-[18px] font-bold leading-snug text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors">
                                {article.headline}
                              </h2>
                              <span className="hidden sm:inline text-xs text-[#6B7280] dark:text-[#9CA3AF] whitespace-nowrap shrink-0">
                                {article.publishedAt}
                              </span>
                            </button>
                          </article>
                        ))}
                      </section>
                    )}

                    {/* TIER 4: 2-Column Opinion / Column Pair with Red Author Kicker */}
                    {frontPageSlots.opinionPair.length > 0 && (
                      <section
                        aria-label="মতামত ও বিশ্লেষণ"
                        className="py-5 border-b border-[#E5E7EB] dark:border-[#2C2A25] grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] dark:divide-[#2C2A25]"
                      >
                        {frontPageSlots.opinionPair.map((article, idx) => (
                          <article
                            key={article.id}
                            className={`flex items-start justify-between gap-4 group ${
                              idx === 0
                                ? 'pb-4 sm:pb-0 sm:pr-5'
                                : 'pt-4 sm:pt-0 sm:pl-5'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="text-left cursor-pointer block"
                              >
                                <h2 className="font-serif text-[17px] sm:text-[18px] font-bold leading-[1.38] text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors mb-2">
                                  <span className="text-[#D90429] dark:text-[#F87171]">
                                    {article.category === 'opinion'
                                      ? `${article.author}-এর মতামত`
                                      : article.categoryLabel}
                                  </span>
                                  <span
                                    className="text-[#9CA3AF] mx-1.5"
                                    aria-hidden="true"
                                  >
                                    •
                                  </span>
                                  {article.headline}
                                </h2>
                              </button>
                              <div className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                {article.publishedAt}
                              </div>
                            </div>

                            {article.imageUrl && (
                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="w-[96px] sm:w-[108px] shrink-0 cursor-pointer"
                              >
                                <NewsImage
                                  src={article.imageUrl}
                                  alt={article.headline}
                                  aspectClass="aspect-[4/3]"
                                />
                              </button>
                            )}
                          </article>
                        ))}
                      </section>
                    )}

                    {/* TIER 5: 2-Column Large Visual Feature Cards */}
                    {frontPageSlots.visualPair.length > 0 && (
                      <section
                        aria-label="বিশেষ প্রতিবেদন"
                        className="py-5 border-b border-[#E5E7EB] dark:border-[#2C2A25] grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] dark:divide-[#2C2A25]"
                      >
                        {frontPageSlots.visualPair.map((article, idx) => (
                          <article
                            key={article.id}
                            className={`group flex flex-col ${
                              idx === 0
                                ? 'pb-5 sm:pb-0 sm:pr-5'
                                : 'pt-5 sm:pt-0 sm:pl-5'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              className="block w-full mb-3 cursor-pointer"
                            >
                              <NewsImage
                                src={article.imageUrl}
                                alt={article.headline}
                                aspectClass="aspect-[16/10]"
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              className="text-left cursor-pointer"
                            >
                              <h2 className="font-serif text-[19px] sm:text-[20px] font-bold leading-[1.35] text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors mb-2">
                                {article.headline}
                              </h2>
                            </button>

                            <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-auto">
                              <span>
                                {article.categoryLabel} · {article.publishedAt}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleBookmark(article.id)}
                                aria-label="সংরক্ষণ করুন"
                                className={`p-1 cursor-pointer ${
                                  bookmarks.includes(article.id)
                                    ? 'text-[#D90429] dark:text-[#F87171]'
                                    : 'hover:text-[#121212] dark:hover:text-white'
                                }`}
                              >
                                <Bookmark
                                  className="w-3.5 h-3.5"
                                  fill={
                                    bookmarks.includes(article.id)
                                      ? 'currentColor'
                                      : 'none'
                                  }
                                />
                              </button>
                            </div>
                          </article>
                        ))}
                      </section>
                    )}

                    {/* TIER 6: Remaining Department Stories */}
                    {frontPageSlots.remaining.length > 0 && (
                      <section aria-labelledby="more-news-heading" className="pt-6">
                        <div className="flex items-center justify-between pb-2.5 border-b-2 border-[#121212] dark:border-[#E5E2DA]">
                          <h2
                            id="more-news-heading"
                            className="font-serif text-lg font-bold text-[#121212] dark:text-[#F2F0EB]"
                          >
                            আরও খবর
                          </h2>
                          <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                            {toBengaliDigits(frontPageSlots.remaining.length)}টি প্রতিবেদন
                          </span>
                        </div>

                        <div className="divide-y divide-[#E5E7EB] dark:divide-[#2C2A25]">
                          {frontPageSlots.remaining.map((article) => (
                            <article
                              key={article.id}
                              className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start group"
                            >
                              <div
                                className={
                                  article.imageUrl ? 'sm:col-span-8' : 'sm:col-span-12'
                                }
                              >
                                <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF] mb-1.5">
                                  <span className="text-[#D90429] dark:text-[#F87171] font-semibold">
                                    {article.categoryLabel}
                                  </span>
                                  <span aria-hidden="true">•</span>
                                  <span>{article.publishedAt}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openArticle(article)}
                                  className="text-left cursor-pointer block"
                                >
                                  <h3 className="font-serif text-[18px] sm:text-[19px] font-bold leading-snug text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors mb-1.5">
                                    {article.headline}
                                  </h3>
                                </button>
                                <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#A8A29E] line-clamp-2 mb-2">
                                  {article.deck}
                                </p>
                                <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                  <span>
                                    {article.author} · {article.dateline}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleBookmark(article.id)}
                                    aria-label="সংরক্ষণ করুন"
                                    className="inline-flex items-center gap-1 hover:text-[#D90429] dark:hover:text-[#FCA5A5] cursor-pointer"
                                  >
                                    <Bookmark
                                      className="w-3.5 h-3.5"
                                      fill={
                                        bookmarks.includes(article.id)
                                          ? 'currentColor'
                                          : 'none'
                                      }
                                    />
                                    <span>
                                      {bookmarks.includes(article.id)
                                        ? 'সংরক্ষিত'
                                        : 'সংরক্ষণ'}
                                    </span>
                                  </button>
                                </div>
                              </div>

                              {article.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() => openArticle(article)}
                                  className="sm:col-span-4 block w-full cursor-pointer"
                                >
                                  <NewsImage
                                    src={article.imageUrl}
                                    alt={article.headline}
                                    aspectClass="aspect-[4/3]"
                                  />
                                </button>
                              )}
                            </article>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  /* Filtered Category / Search / Saved View */
                  <section aria-labelledby="filtered-heading">
                    <div className="flex items-center justify-between pb-3 mb-2 border-b-2 border-[#121212] dark:border-[#E5E2DA]">
                      <h1
                        id="filtered-heading"
                        className="font-serif text-xl sm:text-2xl font-bold text-[#121212] dark:text-[#F2F0EB]"
                      >
                        {showSavedOnly
                          ? 'আপনার সংরক্ষিত সংবাদ'
                          : searchQuery.trim()
                          ? `অনুসন্ধানের ফলাফল: “${searchQuery.trim()}”`
                          : CATEGORIES.find((c) => c.id === selectedCategory)?.label}
                      </h1>
                      <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF] tabular-nums">
                        {toBengaliDigits(filteredStream.length)}টি প্রতিবেদন
                      </span>
                    </div>

                    {filteredStream.length === 0 ? (
                      <div className="py-16 text-center border-b border-[#E5E7EB] dark:border-[#2C2A25]">
                        <p className="font-serif text-lg font-semibold text-[#121212] dark:text-[#F2F0EB] mb-2">
                          {showSavedOnly
                            ? 'এখনো কোনো সংবাদ সংরক্ষণ করা হয়নি'
                            : 'কোনো প্রাসঙ্গিক সংবাদ পাওয়া যায়নি'}
                        </p>
                        <p className="text-sm text-[#6B7280] dark:text-[#A8A29E] mb-5">
                          {showSavedOnly
                            ? 'যেকোনো সংবাদের পাশে থাকা বুকমার্ক আইকনে ক্লিক করে পড়ার জন্য সংরক্ষণ করতে পারেন।'
                            : 'অন্য কোনো শব্দ দিয়ে খুঁজুন অথবা সব খবরে ফিরে যান।'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            resetToFrontPage('all');
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-[#121212] hover:bg-[#D90429] dark:bg-[#F2F0EB] dark:text-[#121212] dark:hover:bg-[#D90429] dark:hover:text-white text-white transition-colors cursor-pointer"
                        >
                          সব খবর দেখুন
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#E5E7EB] dark:divide-[#2C2A25]">
                        {filteredStream.map((article) => (
                          <article
                            key={article.id}
                            className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-start group"
                          >
                            <div
                              className={
                                article.imageUrl ? 'sm:col-span-8' : 'sm:col-span-12'
                              }
                            >
                              <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF] mb-1.5">
                                <span className="text-[#D90429] dark:text-[#F87171] font-semibold">
                                  {article.categoryLabel}
                                </span>
                                <span aria-hidden="true">•</span>
                                <span>{article.publishedAt}</span>
                                <span aria-hidden="true">•</span>
                                <span>{article.readTime}</span>
                              </div>

                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="text-left cursor-pointer block"
                              >
                                <h2 className="font-serif text-[19px] sm:text-[21px] font-bold leading-snug text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors mb-2">
                                  {article.headline}
                                </h2>
                              </button>

                              <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#A8A29E] mb-3">
                                {article.deck}
                              </p>

                              <div className="flex items-center justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                                <span>
                                  {article.author} · {article.dateline}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleBookmark(article.id)}
                                  aria-label="সংরক্ষণ করুন"
                                  className="inline-flex items-center gap-1 hover:text-[#D90429] dark:hover:text-[#FCA5A5] cursor-pointer py-1"
                                >
                                  <Bookmark
                                    className="w-3.5 h-3.5"
                                    fill={
                                      bookmarks.includes(article.id)
                                        ? 'currentColor'
                                        : 'none'
                                    }
                                  />
                                  <span>
                                    {bookmarks.includes(article.id)
                                      ? 'সংরক্ষিত'
                                      : 'সংরক্ষণ'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {article.imageUrl && (
                              <button
                                type="button"
                                onClick={() => openArticle(article)}
                                className="sm:col-span-4 block w-full cursor-pointer"
                              >
                                <NewsImage
                                  src={article.imageUrl}
                                  alt={article.headline}
                                  aspectClass="aspect-[4/3]"
                                />
                              </button>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Right Sidebar Rail (3 Cols: E-Paper Card, Most Read, Reader Poll) */}
              <aside className="lg:col-span-3 lg:pl-6 pt-8 lg:pt-0 space-y-7">
                {/* Compact E-Paper Edition Card */}
                <section
                  aria-labelledby="epaper-promo-heading"
                  className="p-4 bg-[#F8FAFC] dark:bg-[#1B1A17] border border-[#E5E7EB] dark:border-[#2C2A25] border-t-2 border-t-[#D90429] dark:border-t-[#F87171] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="text-[#D90429] dark:text-[#F87171]">
                      আজকের ই-পেপার
                    </span>
                    <span className="text-[#6B7280] dark:text-[#9CA3AF]">
                      ৪ পৃষ্ঠা
                    </span>
                  </div>
                  <h2
                    id="epaper-promo-heading"
                    className="font-serif text-lg font-bold text-[#121212] dark:text-[#F2F0EB]"
                  >
                    গনকথা ছাপা সংস্করণ
                  </h2>
                  <p className="text-xs leading-relaxed text-[#4B5563] dark:text-[#D6D3CD]">
                    {formatBengaliDayAndDate(currentTime)} তারিখের পূর্ণাঙ্গ ছাপা পত্রিকার ডিজিটাল সংস্করণ পড়ুন ও প্রিন্ট করুন।
                  </p>
                  <div className="pt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEPaper(1)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#121212] hover:bg-[#D90429] dark:bg-[#F2F0EB] dark:text-[#121212] dark:hover:bg-[#D90429] dark:hover:text-white text-white transition-colors cursor-pointer"
                    >
                      <Newspaper className="w-3.5 h-3.5" />
                      <span>পড়ুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEPaper(4)}
                      className="px-3 py-2 text-xs font-medium border border-[#D1D5DB] dark:border-[#3A3730] text-[#121212] dark:text-[#F2F0EB] hover:bg-white dark:hover:bg-[#262420] transition-colors cursor-pointer"
                    >
                      মতামত পাতা
                    </button>
                  </div>
                </section>

                {/* Most Read Ranked List */}
                <section aria-labelledby="most-read-heading">
                  <h2
                    id="most-read-heading"
                    className="font-serif text-lg font-bold text-[#121212] dark:text-[#F2F0EB] pb-2 mb-1 border-b-2 border-[#121212] dark:border-[#E5E2DA]"
                  >
                    সর্বাধিক পঠিত
                  </h2>
                  <ol className="divide-y divide-[#E5E7EB] dark:divide-[#2C2A25]">
                    {mostReadArticles.map((item, idx) => (
                      <li key={item.id} className="py-3">
                        <button
                          type="button"
                          onClick={() => openArticle(item)}
                          className="w-full text-left flex items-start gap-3 group cursor-pointer"
                        >
                          <span className="font-serif text-xl font-bold text-[#D90429] dark:text-[#F87171] tabular-nums leading-none pt-0.5 shrink-0">
                            {BENGALI_INDEX[idx]}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-serif text-[14px] font-semibold leading-snug text-[#121212] dark:text-[#F2F0EB] group-hover:text-[#0066CC] dark:group-hover:text-[#60A5FA] transition-colors">
                              {item.headline}
                            </h3>
                            <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] mt-1 inline-block">
                              {item.categoryLabel} · {item.readTime}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>

                {/* Reader Poll */}
                <ReaderPoll poll={INITIAL_POLL} />
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Clean Light/Dark Editorial Footer matching Prothom Alo white aesthetic */}
      <footer className="no-print border-t-2 border-[#121212] dark:border-[#3A3730] bg-[#F8FAFC] dark:bg-[#0B0B0A] text-[#121212] dark:text-[#F2F0EB] mt-auto">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#E5E7EB] dark:border-white/15">
            <div className="md:col-span-5 space-y-3">
              <GonokothaLogo size="lg" variant="default" />
              <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#D6D3CD] max-w-sm">
                সত্য, ন্যায্যতা ও জনমানুষের কণ্ঠস্বর তুলে ধরতে প্রতিশ্রুতিবদ্ধ একটি স্বাধীন বাংলা সংবাদমাধ্যম।
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#A8A29E]">
                সম্পাদকীয় কার্যালয়: ২৪ কারওয়ান বাজার, ঢাকা-১২১৫ · ইমেইল: news@gonokotha.com
              </p>
            </div>

            <div className="md:col-span-4">
              <h3 className="font-serif text-sm font-bold text-[#121212] dark:text-white mb-3">
                বিভাগসমূহ
              </h3>
              <div className="grid grid-cols-2 gap-2 text-sm text-[#374151] dark:text-[#D6D3CD]">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => resetToFrontPage(cat.id)}
                    className="text-left hover:text-[#0066CC] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-serif text-sm font-bold text-[#121212] dark:text-white">
                সংস্করণ ও সেবা
              </h3>
              <p className="text-xs leading-relaxed text-[#4B5563] dark:text-[#D6D3CD]">
                প্রতিদিন সকালের নির্বাচিত খবর ও বিশ্লেষণ সরাসরি আপনার ইমেইলে পেতে নিবন্ধন করুন।
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEPaper(1)}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#121212] text-white hover:bg-[#D90429] dark:bg-[#F2F0EB] dark:text-[#121212] dark:hover:bg-[#D90429] dark:hover:text-white transition-colors cursor-pointer"
                >
                  আজকের ই-পেপার
                </button>
                <button
                  type="button"
                  onClick={() => setIsNewsletterOpen(true)}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#D1D5DB] dark:border-white/40 text-[#121212] dark:text-white hover:bg-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  সাবস্ক্রাইব
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveArticle(null);
                    setShowEPaper(false);
                    setShowAdminPanel(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#D1D5DB] dark:border-white/40 text-[#121212] dark:text-white hover:bg-white dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  এডমিন লগইন
                </button>
              </div>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7280] dark:text-[#A8A29E]">
            <span>
              © {formatBengaliYear(currentTime)} গনকথা.কম — সর্বস্বত্ব সংরক্ষিত
            </span>
            <span>সম্পাদক: রাসেল সিকদার · প্রকাশক: গনকথা মিডিয়া লিমিটেড</span>
          </div>
        </div>
      </footer>

      <NewsletterModal
        isOpen={isNewsletterOpen}
        onClose={() => setIsNewsletterOpen(false)}
      />
    </div>
  );
}
