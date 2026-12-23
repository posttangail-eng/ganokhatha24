import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  ArrowRight,
  Bookmark,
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

const TOP_NAV_CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'all', label: 'সর্বশেষ' },
  { id: 'bangladesh', label: 'বাংলাদেশ' },
  { id: 'politics', label: 'রাজনীতি' },
  { id: 'international', label: 'আন্তর্জাতিক' },
  { id: 'opinion', label: 'মতামত' },
];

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

  const featuredArticles = useMemo(
    () =>
      allArticles
        .filter((a) => a.tier === 'featured' && a.id !== leadArticle?.id)
        .slice(0, 3),
    [allArticles, leadArticle]
  );

  const opinionArticles = useMemo(
    () => allArticles.filter((a) => a.category === 'opinion'),
    [allArticles]
  );

  const mostReadArticles = useMemo(
    () =>
      [...allArticles]
        .sort((a, b) => b.readCount - a.readCount)
        .slice(0, 5),
    [allArticles]
  );

  const filteredStream = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const featuredIds = new Set(featuredArticles.map((f) => f.id));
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
      // On default front page view (all + no search + not saved), avoid duplicating lead & featured trio in the bottom stream
      if (selectedCategory === 'all' && !showSavedOnly && !query) {
        return article.id !== leadArticle?.id && !featuredIds.has(article.id);
      }
      return true;
    });
  }, [
    allArticles,
    featuredArticles,
    leadArticle,
    selectedCategory,
    searchQuery,
    showSavedOnly,
    bookmarks,
  ]);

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
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#111110] dark:bg-[#121211] dark:text-[#F2F0EB]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF8F3] dark:bg-[#161513] border-b-2 border-[#111110] dark:border-[#3A3730]">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Lockup with Bespoke Logo */}
          <button
            type="button"
            onClick={() => resetToFrontPage('all')}
            className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111110]"
            aria-label="গনকথা.কম প্রচ্ছদ"
          >
            <GonokothaLogo size="md" variant="default" />
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E] dark:text-[#A8A29E]"
          >
            {TOP_NAV_CATEGORIES.map((item) => {
              const isActive =
                !activeArticle &&
                !showEPaper &&
                !showAdminPanel &&
                !showSavedOnly &&
                selectedCategory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => resetToFrontPage(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#991B1B] dark:border-[#F87171] text-[#111110] dark:text-[#F2F0EB] font-semibold'
                      : 'border-transparent hover:text-[#111110] dark:hover:text-[#F2F0EB] hover:border-[#C9C3B5] dark:hover:border-[#3A3730]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsNewsletterOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              সাবস্ক্রাইব
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6">
        {/* User-Provided Masthead Banner on Front Page */}
        {!activeArticle && !showAdminPanel && !showEPaper && (
          <section aria-label="গনকথা.কম ব্যানার" className="pt-4 pb-2 no-print">
            <div className="w-full overflow-hidden rounded-sm border border-[#DDD8CC] dark:border-[#2C2A25] bg-white">
              <img
                src="/assets/aistudio/file_000000006ea88211a85c520ce232e112_f3135ce4.png"
                alt="গনকথা.কম — সত্যের কথা সবার আগে"
                referrerPolicy="no-referrer"
                className="w-full h-auto block object-contain"
              />
            </div>
          </section>
        )}

        {/* Operational Utility Ribbon (Outside Top Bar) */}
        <div className="no-print py-3 border-b border-[#DDD8CC] dark:border-[#2C2A25] flex flex-wrap items-center justify-between gap-3 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-medium text-[#111110] dark:text-[#F2F0EB]">
              {formatBengaliDayAndDate(currentTime)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatBanglaCalendarDate(currentTime)}</span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">ঢাকা সংস্করণ</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {searchOpen ? (
              <div className="flex items-center border border-[#C9C3B5] dark:border-[#3A3730] bg-white dark:bg-[#1A1917] rounded-sm px-2.5 py-1">
                <Search className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A8A29E] mr-1.5 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setActiveArticle(null);
                    setShowEPaper(false);
                    setSearchQuery(e.target.value);
                  }}
                  placeholder="শিরোনাম বা বিষয় খুঁজুন..."
                  autoFocus
                  className="w-40 sm:w-52 text-xs bg-transparent text-[#111110] dark:text-[#F2F0EB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  aria-label="অনুসন্ধান বন্ধ করুন"
                  className="ml-1 text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm hover:bg-[#EFECE4] dark:hover:bg-[#262420] text-[#111110] dark:text-[#F2F0EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>অনুসন্ধান</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveArticle(null);
                setShowEPaper(false);
                setShowSavedOnly((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showSavedOnly && !activeArticle && !showEPaper
                  ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110]'
                  : 'hover:bg-[#EFECE4] dark:hover:bg-[#262420] text-[#111110] dark:text-[#F2F0EB]'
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
              onClick={() => openEPaper(1)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEPaper
                  ? 'bg-[#991B1B] border-[#991B1B] text-white'
                  : 'bg-[#111110] border-[#111110] text-white hover:bg-[#991B1B] hover:border-[#991B1B] dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:border-[#991B1B] dark:hover:text-white'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" />
              <span>ই-পেপার</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveArticle(null);
                setShowEPaper(false);
                setShowAdminPanel((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAdminPanel
                  ? 'bg-[#111110] border-[#111110] text-white dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110]'
                  : 'bg-[#EFECE4] dark:bg-[#1B1A17] border-[#C9C3B5] dark:border-[#3A3730] hover:border-[#111110] dark:hover:border-[#F2F0EB] text-[#111110] dark:text-[#F2F0EB]'
              }`}
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>এডমিন পোস্ট</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'দিনের পড়া মোড' : 'রাতের পড়া মোড'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm hover:bg-[#EFECE4] dark:hover:bg-[#262420] text-[#111110] dark:text-[#F2F0EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">দিনের পড়া</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">রাতের পড়া</span>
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
          <div className="pb-20">
            {/* Sliding Right-to-Left Headline Ticker */}
            {tickerStories.length > 0 && (
              <div className="py-2.5 border-b border-[#111110] dark:border-[#3A3730] flex items-center gap-3">
                <span className="px-2.5 py-1 bg-[#991B1B] text-white text-xs font-bold rounded-xs whitespace-nowrap shrink-0">
                  শিরোনাম
                </span>

                <div
                  className="headline-marquee-container relative flex-1 overflow-hidden"
                  aria-label="সর্বশেষ শিরোনাম"
                >
                  <div className="animate-headline-marquee text-xs sm:text-sm whitespace-nowrap">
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
                              className="text-[#111110] dark:text-[#E7E4DC] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {item.headline}
                            </button>
                            <span
                              className="text-[#991B1B] dark:text-[#F87171] font-bold select-none"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Category Filter Toolbar */}
            <div
              className="py-3 border-b border-[#DDD8CC] dark:border-[#2C2A25] flex items-center gap-2 overflow-x-auto"
              role="tablist"
              aria-label="সংবাদ বিভাগ"
            >
              {CATEGORIES.map((cat) => {
                const active = !showSavedOnly && selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setShowSavedOnly(false);
                      setSelectedCategory(cat.id);
                    }}
                    className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110]'
                        : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] hover:bg-[#EFECE4] dark:hover:bg-[#262420]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* TIER 1: Dominant Lead Story Hero (Shown on Default Front Page) */}
            {isDefaultFrontPage && (
              <section
                aria-labelledby="lead-story-heading"
                className="py-8 sm:py-10 border-b border-[#DDD8CC] dark:border-[#2C2A25]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div className="lg:col-span-7">
                    <button
                      type="button"
                      onClick={() => openArticle(leadArticle)}
                      className="block w-full h-full text-left group cursor-pointer"
                    >
                      <NewsImage
                        key={leadArticle.id}
                        src={leadArticle.imageUrl}
                        alt={leadArticle.headline}
                        aspectClass="aspect-[16/9] lg:h-full"
                        className="rounded-sm"
                      />
                    </button>
                  </div>

                  <div className="lg:col-span-5 flex flex-col justify-between py-1">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-medium text-[#57534E] dark:text-[#A8A29E] mb-3">
                        <span className="text-[#991B1B] dark:text-[#F87171] font-semibold">
                          প্রধান সংবাদ · {leadArticle.categoryLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{leadArticle.publishedAt}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openArticle(leadArticle)}
                        className="text-left group cursor-pointer"
                      >
                        <h1
                          id="lead-story-heading"
                          className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-bold leading-[1.3] text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors headline-balance mb-4"
                        >
                          {leadArticle.headline}
                        </h1>
                      </button>

                      <p className="text-base leading-relaxed text-[#44403C] dark:text-[#D6D3CD] mb-5">
                        {leadArticle.deck}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#DDD8CC] dark:border-[#2C2A25] flex items-center justify-between gap-4">
                      <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                        <span className="font-semibold text-[#111110] dark:text-[#F2F0EB]">
                          {leadArticle.author}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{leadArticle.readTime}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleBookmark(leadArticle.id)}
                          aria-label="সংবাদ সংরক্ষণ করুন"
                          className={`p-2 rounded-sm border transition-colors cursor-pointer ${
                            bookmarks.includes(leadArticle.id)
                              ? 'bg-[#111110] border-[#111110] text-white dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110]'
                              : 'border-[#C9C3B5] dark:border-[#3A3730] text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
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
                        <button
                          type="button"
                          onClick={() => openArticle(leadArticle)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>বিস্তারিত পড়ুন</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* TIER 2: Secondary Featured Trio (Shown on Default Front Page) */}
            {isDefaultFrontPage && (
              <section
                aria-labelledby="featured-heading"
                className="py-10 border-b border-[#DDD8CC] dark:border-[#2C2A25]"
              >
                <div className="flex items-baseline justify-between mb-6 pb-2 border-b-2 border-[#111110] dark:border-[#E5E2DA]">
                  <h2
                    id="featured-heading"
                    className="font-serif text-xl font-bold text-[#111110] dark:text-[#F2F0EB]"
                  >
                    শীর্ষ প্রতিবেদন
                  </h2>
                  <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                    আজকের বিশেষ বাছাই
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {featuredArticles.map((article) => (
                    <article
                      key={article.id}
                      className="flex flex-col justify-between group"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => openArticle(article)}
                          className="block w-full text-left cursor-pointer mb-3.5"
                        >
                          <NewsImage
                            src={article.imageUrl}
                            alt={article.headline}
                            aspectClass="aspect-[4/3]"
                            className="rounded-sm"
                          />
                        </button>

                        <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E] mb-2">
                          <span className="text-[#991B1B] dark:text-[#F87171] font-semibold">
                            {article.categoryLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{article.readTime}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openArticle(article)}
                          className="text-left cursor-pointer"
                        >
                          <h3 className="font-serif text-lg sm:text-xl font-bold leading-snug text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors headline-balance mb-2.5">
                            {article.headline}
                          </h3>
                        </button>

                        <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E] line-clamp-2 mb-4">
                          {article.deck}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#DDD8CC] dark:border-[#2C2A25] flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E]">
                        <span>{article.author}</span>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(article.id)}
                          aria-label="সংরক্ষণ করুন"
                          className="p-1.5 hover:text-[#991B1B] dark:hover:text-[#FCA5A5] cursor-pointer"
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
                </div>
              </section>
            )}

            {/* TIER 3: Department News Stream + Editorial/Most-Read/Poll Sidebar */}
            <section className="pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
              {/* Left 8 Cols: Filtered / Department Stream */}
              <div className="lg:col-span-8">
                <div className="flex items-center justify-between pb-3 mb-2 border-b-2 border-[#111110] dark:border-[#E5E2DA]">
                  <h2 className="font-serif text-xl font-bold text-[#111110] dark:text-[#F2F0EB]">
                    {showSavedOnly
                      ? 'আপনার সংরক্ষিত সংবাদ'
                      : searchQuery.trim()
                      ? `অনুসন্ধানের ফলাফল: “${searchQuery.trim()}”`
                      : selectedCategory === 'all'
                      ? 'বিভাগীয় ও সাম্প্রতিক সংবাদ'
                      : CATEGORIES.find((c) => c.id === selectedCategory)?.label}
                  </h2>
                  <span className="text-xs text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                    {toBengaliDigits(filteredStream.length)}টি প্রতিবেদন
                  </span>
                </div>

                {filteredStream.length === 0 ? (
                  <div className="py-16 text-center border-b border-[#DDD8CC] dark:border-[#2C2A25]">
                    <p className="font-serif text-lg font-semibold text-[#111110] dark:text-[#F2F0EB] mb-2">
                      {showSavedOnly
                        ? 'এখনো কোনো সংবাদ সংরক্ষণ করা হয়নি'
                        : 'কোনো প্রাসঙ্গিক সংবাদ পাওয়া যায়নি'}
                    </p>
                    <p className="text-sm text-[#57534E] dark:text-[#A8A29E] mb-5">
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
                      className="px-4 py-2 text-xs font-semibold bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white rounded-sm cursor-pointer transition-colors"
                    >
                      সব খবর দেখুন
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#DDD8CC] dark:divide-[#2C2A25]">
                    {filteredStream.map((article) => (
                      <article
                        key={article.id}
                        className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-5 items-start group"
                      >
                        <div
                          className={
                            article.imageUrl ? 'sm:col-span-8' : 'sm:col-span-12'
                          }
                        >
                          <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E] mb-2">
                            <span className="text-[#991B1B] dark:text-[#F87171] font-semibold">
                              {article.categoryLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{article.publishedAt}</span>
                            <span aria-hidden="true">·</span>
                            <span>{article.readTime}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => openArticle(article)}
                            className="text-left cursor-pointer block"
                          >
                            <h3 className="font-serif text-lg sm:text-xl font-bold leading-snug text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors headline-balance mb-2">
                              {article.headline}
                            </h3>
                          </button>

                          <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E] mb-3">
                            {article.deck}
                          </p>

                          <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A8A29E]">
                            <span>
                              {article.author} · {article.dateline}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(article.id)}
                              aria-label="সংরক্ষণ করুন"
                              className="inline-flex items-center gap-1 hover:text-[#991B1B] dark:hover:text-[#FCA5A5] cursor-pointer py-1"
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
                          <div className="sm:col-span-4">
                            <button
                              type="button"
                              onClick={() => openArticle(article)}
                              className="block w-full cursor-pointer"
                            >
                              <NewsImage
                                src={article.imageUrl}
                                alt={article.headline}
                                aspectClass="aspect-[4/3]"
                                className="rounded-sm"
                              />
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* Right 4 Cols: E-Paper Teaser, Editorial Opinion, Most Read & Reader Poll */}
              <aside className="lg:col-span-4 space-y-10">
                {/* Daily E-Paper Edition Card */}
                <section
                  aria-labelledby="epaper-promo-heading"
                  className="p-5 bg-[#FAF6EC] dark:bg-[#1A1917] border-2 border-[#111110] dark:border-[#3A3730] rounded-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#111110]/25 dark:border-[#3A3730]">
                    <span className="text-xs font-bold text-[#991B1B] dark:text-[#F87171]">
                      আজকের ছাপা সংস্করণ
                    </span>
                    <span className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                      ৪ পৃষ্ঠা
                    </span>
                  </div>
                  <h2
                    id="epaper-promo-heading"
                    className="font-serif text-xl font-bold text-[#111110] dark:text-[#F2F0EB]"
                  >
                    গনকথা ই-পেপার
                  </h2>
                  <p className="text-xs leading-relaxed text-[#44403C] dark:text-[#D6D3CD]">
                    {formatBengaliDayAndDate(currentTime)} তারিখের পূর্ণাঙ্গ ছাপা পত্রিকার আদলে সাজানো ডিজিটাল সংস্করণ পড়ুন, জুম করুন ও প্রিন্ট করুন।
                  </p>
                  <div className="pt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEPaper(1)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white rounded-sm transition-colors cursor-pointer"
                    >
                      <Newspaper className="w-3.5 h-3.5" />
                      <span>ই-পেপার পড়ুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEPaper(4)}
                      className="px-3 py-2 text-xs font-medium border border-[#C9C3B5] dark:border-[#3A3730] text-[#111110] dark:text-[#F2F0EB] hover:bg-[#EFECE4] dark:hover:bg-[#262420] rounded-sm transition-colors cursor-pointer"
                    >
                      সম্পাদকীয় পাতা
                    </button>
                  </div>
                </section>

                {/* Editorial & Opinion */}
                <section aria-labelledby="opinion-heading">
                  <div className="flex items-center justify-between pb-3 mb-4 border-b-2 border-[#111110] dark:border-[#E5E2DA]">
                    <h2
                      id="opinion-heading"
                      className="font-serif text-lg font-bold text-[#111110] dark:text-[#F2F0EB]"
                    >
                      সম্পাদকীয় ও মতামত
                    </h2>
                    <button
                      type="button"
                      onClick={() => resetToFrontPage('opinion')}
                      className="text-xs font-medium text-[#991B1B] dark:text-[#F87171] hover:underline cursor-pointer"
                    >
                      সব মতামত
                    </button>
                  </div>

                  <div className="divide-y divide-[#DDD8CC] dark:divide-[#2C2A25]">
                    {opinionArticles.map((op) => (
                      <article key={op.id} className="py-4 first:pt-1">
                        <button
                          type="button"
                          onClick={() => openArticle(op)}
                          className="text-left group cursor-pointer block"
                        >
                          <h3 className="font-serif text-base font-bold leading-snug text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors mb-2">
                            {op.headline}
                          </h3>
                        </button>
                        <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E] mb-2">
                          {op.deck}
                        </p>
                        <div className="text-xs font-medium text-[#111110] dark:text-[#F2F0EB]">
                          {op.author}{' '}
                          <span className="font-normal text-[#57534E] dark:text-[#A8A29E]">
                            · {op.authorRole}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>

                {/* Most Read Ranked List */}
                <section aria-labelledby="most-read-heading">
                  <h2
                    id="most-read-heading"
                    className="font-serif text-lg font-bold text-[#111110] dark:text-[#F2F0EB] pb-3 mb-2 border-b-2 border-[#111110] dark:border-[#E5E2DA]"
                  >
                    সর্বাধিক পঠিত
                  </h2>
                  <ol className="divide-y divide-[#DDD8CC] dark:divide-[#2C2A25]">
                    {mostReadArticles.map((item, idx) => (
                      <li key={item.id} className="py-3.5">
                        <button
                          type="button"
                          onClick={() => openArticle(item)}
                          className="w-full text-left flex items-start gap-3.5 group cursor-pointer"
                        >
                          <span className="font-serif text-xl font-bold text-[#991B1B] dark:text-[#F87171] tabular-nums leading-none pt-0.5 shrink-0">
                            {BENGALI_INDEX[idx]}.
                          </span>
                          <div>
                            <h3 className="font-serif text-sm font-semibold leading-snug text-[#111110] dark:text-[#F2F0EB] group-hover:text-[#991B1B] dark:group-hover:text-[#FCA5A5] transition-colors">
                              {item.headline}
                            </h3>
                            <span className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1 inline-block">
                              {item.categoryLabel} · {item.readTime}
                            </span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>

                {/* Interactive Reader Poll */}
                <ReaderPoll poll={INITIAL_POLL} />
              </aside>
            </section>
          </div>
        )}
      </main>

      {/* Editorial Broadsheet Footer */}
      <footer className="border-t-4 border-[#111110] dark:border-[#3A3730] bg-[#161513] dark:bg-[#0B0B0A] text-[#F2F0EB] mt-auto">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-white/15">
            <div className="md:col-span-5 space-y-3">
              <GonokothaLogo size="lg" variant="onDark" />
              <p className="text-sm leading-relaxed text-[#D6D3CD] max-w-sm">
                সত্য, ন্যায্যতা ও জনমানুষের কণ্ঠস্বর তুলে ধরতে প্রতিশ্রুতিবদ্ধ একটি স্বাধীন বাংলা সংবাদমাধ্যম।
              </p>
              <p className="text-xs text-[#A8A29E]">
                সম্পাদকীয় কার্যালয়: ২৪ কারওয়ান বাজার, ঢাকা-১২১৫ · ইমেইল: news@gonokotha.com
              </p>
            </div>

            <div className="md:col-span-4">
              <h3 className="font-serif text-sm font-bold text-white mb-3">
                বিভাগসমূহ
              </h3>
              <div className="grid grid-cols-2 gap-2 text-sm text-[#D6D3CD]">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => resetToFrontPage(cat.id)}
                    className="text-left hover:text-white transition-colors cursor-pointer"
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-serif text-sm font-bold text-white">
                সংবাদপত্র সংস্করণ
              </h3>
              <p className="text-xs leading-relaxed text-[#D6D3CD]">
                প্রতিদিন সকালের নির্বাচিত খবর ও বিশ্লেষণ আপনার ইমেইলে পেতে নিবন্ধন করুন।
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEPaper(1)}
                  className="px-4 py-2 text-xs font-semibold bg-white text-[#111110] hover:bg-[#EFECE4] rounded-sm transition-colors cursor-pointer"
                >
                  আজকের ই-পেপার
                </button>
                <button
                  type="button"
                  onClick={() => setIsNewsletterOpen(true)}
                  className="px-4 py-2 text-xs font-semibold border border-white/60 text-white hover:bg-white/10 rounded-sm transition-colors cursor-pointer"
                >
                  নিউজলেটার সাবস্ক্রাইব
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveArticle(null);
                    setShowEPaper(false);
                    setShowAdminPanel(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-4 py-2 text-xs font-semibold border border-white/60 text-white rounded-sm hover:bg-white/10 transition-colors cursor-pointer"
                >
                  এডমিন লগইন
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A8A29E]">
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
