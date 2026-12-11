import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { CATEGORIES } from '../data/newsData';
import {
  getCachedMediaUrl,
  isMediaReference,
  resolveMediaUrl,
} from '../services/mediaService';
import { CategoryId, NewsArticle } from '../types/news';
import { formatBengaliDayAndDate, toBengaliDigits } from '../utils/bengaliDate';
import { normalizeNewsImageUrl } from '../utils/imageUrl';

export interface PhotocardDraft {
  headline: string;
  deck?: string;
  categoryLabel: string;
  publishedAt: string;
  imageUrl?: string;
  author?: string;
}

interface PhotocardStudioProps {
  initialDraft: PhotocardDraft;
  articles?: NewsArticle[];
}

type CardAspect = 'square' | 'portrait';
type CardTheme = 'classic' | 'light' | 'dark';

const EXTRA_CARD_CATEGORIES = [
  'ব্রেকিং নিউজ',
  'বিশেষ প্রতিবেদন',
  'সারাদেশ',
  'শিক্ষা',
  'স্বাস্থ্য',
  'বিনোদন',
  'অপরাধ',
  'আইন ও আদালত',
  'চাকরি',
  'প্রবাস',
  'ধর্ম',
  'লাইফস্টাইল',
];

const PHOTOCARD_CATEGORY_LABELS = Array.from(
  new Set([...CATEGORIES.map((c) => c.label), ...EXTRA_CARD_CATEGORIES])
);

const MIN_HEADLINE_SIZE = 26;
const MAX_HEADLINE_SIZE = 76;

const LOGO_URL =
  '/assets/aistudio/file_000000002ec08230856755e5b4a46dd1_1cafe826.png';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const word = words[i];
    const testLine = `${currentLine} ${word}`;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) {
        const remaining = [currentLine, ...words.slice(i + 1)].join(' ');
        let trimmed = remaining;
        while (
          trimmed.length > 3 &&
          ctx.measureText(`${trimmed}...`).width > maxWidth
        ) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === remaining ? trimmed : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(currentLine);
  return lines;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.width / img.height;
  const targetRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export const PhotocardStudio: React.FC<PhotocardStudioProps> = ({
  initialDraft,
  articles = [],
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasAutoFilledRef = useRef(false);

  const [headline, setHeadline] = useState(
    initialDraft.headline ||
      articles[0]?.headline ||
      'রাজধানীর গণপরিবহনে নতুন দিগন্ত: মেট্রোরেল করিডরের সাথে যুক্ত হচ্ছে সমন্বিত ফিডার বাস'
  );
  const [categoryLabel, setCategoryLabel] = useState(
    initialDraft.categoryLabel || articles[0]?.categoryLabel || 'বাংলাদেশ'
  );
  const [autoDate, setAutoDate] = useState(true);
  const [dateLabel, setDateLabel] = useState(() => formatBengaliDayAndDate());
  const [imageUrl, setImageUrl] = useState(
    normalizeNewsImageUrl(initialDraft.imageUrl) ||
      normalizeNewsImageUrl(articles[0]?.imageUrl) ||
      '/src/assets/images/lead_dhaka_metro_infrastructure_1796452520893.jpg'
  );
  const [selectedPickerCategory, setSelectedPickerCategory] =
    useState<CategoryId>('all');
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    !initialDraft.headline && articles[0]?.id ? articles[0].id : ''
  );
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [aspect, setAspect] = useState<CardAspect>('square');
  const [theme, setTheme] = useState<CardTheme>('classic');
  const [customHeadlineSize, setCustomHeadlineSize] = useState<number | null>(
    null
  );
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [renderError, setRenderError] = useState('');
  const [isRendering, setIsRendering] = useState(false);

  const defaultHeadlineSize = aspect === 'square' ? 46 : 52;
  const activeHeadlineSize = customHeadlineSize ?? defaultHeadlineSize;

  useEffect(() => {
    if (!autoDate) return;
    setDateLabel(formatBengaliDayAndDate());
    const timer = window.setInterval(() => {
      setDateLabel(formatBengaliDayAndDate());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [autoDate]);

  const filteredArticles = useMemo(() => {
    if (selectedPickerCategory === 'all') return articles;
    return articles.filter((a) => a.category === selectedPickerCategory);
  }, [articles, selectedPickerCategory]);

  const applyArticleToPhotocard = useCallback(
    (article: NewsArticle) => {
      setSelectedArticleId(article.id);
      setHeadline(article.headline);
      setCategoryLabel(article.categoryLabel || 'বাংলাদেশ');
      setIsCustomCategory(false);
      if (autoDate) {
        setDateLabel(formatBengaliDayAndDate());
      } else if (article.publishedAt) {
        setDateLabel(article.publishedAt);
      }
      const normalizedImg = normalizeNewsImageUrl(article.imageUrl);
      if (normalizedImg) {
        setImageUrl(normalizedImg);
      }
    },
    [autoDate]
  );

  useEffect(() => {
    if (initialDraft.headline) {
      setHeadline(initialDraft.headline);
      setCategoryLabel(initialDraft.categoryLabel || 'বাংলাদেশ');
      setIsCustomCategory(
        Boolean(
          initialDraft.categoryLabel &&
            !PHOTOCARD_CATEGORY_LABELS.includes(initialDraft.categoryLabel)
        )
      );
      if (autoDate) {
        setDateLabel(formatBengaliDayAndDate());
      } else if (initialDraft.publishedAt) {
        setDateLabel(initialDraft.publishedAt);
      }
      const normalizedImg = normalizeNewsImageUrl(initialDraft.imageUrl);
      if (normalizedImg) {
        setImageUrl(normalizedImg);
      }
      setSelectedArticleId('');
      hasAutoFilledRef.current = true;
    } else if (!hasAutoFilledRef.current && articles.length > 0) {
      applyArticleToPhotocard(articles[0]);
      hasAutoFilledRef.current = true;
    }
  }, [initialDraft, articles, autoDate, applyArticleToPhotocard]);

  const drawPhotocard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsRendering(true);
    setRenderError('');

    const width = 1080;
    const height = aspect === 'square' ? 1080 : 1350;
    canvas.width = width;
    canvas.height = height;

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch {
      // Proceed with fallback system fonts if font readiness fails
    }

    const palette =
      theme === 'dark'
        ? {
            bg: '#140C0D',
            panel: '#1F1113',
            headline: '#FAF0F0',
            accent: '#DC2626',
            subtext: '#E5C7C7',
            footerBg: '#7F1D1D',
            footerText: '#FFFFFF',
            border: '#4B2328',
          }
        : theme === 'light'
        ? {
            bg: '#FFFDFD',
            panel: '#FFFFFF',
            headline: '#1A1111',
            accent: '#B91C1C',
            subtext: '#4E3B3B',
            footerBg: '#991B1B',
            footerText: '#FFFFFF',
            border: '#E5BABA',
          }
        : {
            bg: '#7F1D1D',
            panel: '#FFFDFD',
            headline: '#7F1D1D',
            accent: '#B91C1C',
            subtext: '#4E3B3B',
            footerBg: '#991B1B',
            footerText: '#FFFFFF',
            border: '#F1D2D2',
          };

    // 1. Canvas Background
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    // Layout geometry
    const margin = 44;
    const photoHeight = aspect === 'square' ? 545 : 700;
    const photoWidth = width - margin * 2;
    const photoX = margin;
    const photoY = margin;

    // 2. Photo Box with Subtle Frame
    ctx.save();
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(photoX, photoY, photoWidth, photoHeight);

    if (imageUrl) {
      try {
        const effectiveSrc = isMediaReference(imageUrl)
          ? getCachedMediaUrl(imageUrl) ?? (await resolveMediaUrl(imageUrl))
          : imageUrl;
        if (!effectiveSrc) {
          throw new Error('Media image not found');
        }
        const photoImg = await loadImage(effectiveSrc);
        drawCoverImage(ctx, photoImg, photoX, photoY, photoWidth, photoHeight);
      } catch {
        // Fallback neutral surface if remote image blocks CORS
        ctx.fillStyle = '#292524';
        ctx.fillRect(photoX, photoY, photoWidth, photoHeight);
        ctx.fillStyle = '#E7E5E4';
        ctx.font = '600 26px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          'ছবি লোড হয়নি — ডিভাইস থেকে ছবি আপলোড করুন',
          width / 2,
          photoY + photoHeight / 2
        );
        ctx.textAlign = 'left';
      }
    }

    // Subtle dark gradient at bottom of photo for visual depth
    const photoGrad = ctx.createLinearGradient(
      0,
      photoY + photoHeight - 130,
      0,
      photoY + photoHeight
    );
    photoGrad.addColorStop(0, 'rgba(0,0,0,0)');
    photoGrad.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = photoGrad;
    ctx.fillRect(photoX, photoY + photoHeight - 130, photoWidth, 130);

    // Outer hairline around photo
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 3;
    ctx.strokeRect(photoX, photoY, photoWidth, photoHeight);
    ctx.restore();

    // 3. Category Badge (Sharp Editorial Ribbon at Bottom-Left of Photo)
    ctx.save();
    ctx.font = '700 24px "Hind Siliguri", sans-serif';
    const catText = categoryLabel.trim() || 'বাংলাদেশ';
    const catWidth = ctx.measureText(catText).width + 44;
    const catX = photoX + 24;
    const catY = photoY + photoHeight - 66;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(catX, catY, catWidth, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(catText, catX + 22, catY + 23);
    ctx.restore();

    // 4. Floating Circular Logo Emblem Overlapping Photo & Headline Card
    const cardY = photoY + photoHeight + 18;
    const footerHeight = 84;
    const cardHeight = height - cardY - footerHeight - 24;

    ctx.fillStyle = palette.panel;
    ctx.fillRect(margin, cardY, photoWidth, cardHeight);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(margin, cardY, photoWidth, cardHeight);

    // Draw Circular Logo at top-right overlapping photo border
    const logoRadius = 64;
    const logoCenterX = width - margin - logoRadius - 22;
    const logoCenterY = photoY + photoHeight + 4;

    try {
      const logoImg = await loadImage(LOGO_URL);
      ctx.save();
      ctx.beginPath();
      ctx.arc(logoCenterX, logoCenterY, logoRadius + 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = palette.accent;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(logoCenterX, logoCenterY, logoRadius, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        logoImg,
        logoCenterX - logoRadius,
        logoCenterY - logoRadius,
        logoRadius * 2,
        logoRadius * 2
      );
      ctx.restore();
    } catch {
      // Ignore if logo fails
    }

    // 5. Editorial Date & Brand Kicker inside Headline Card
    const textPaddingX = 36;
    const textStartX = margin + textPaddingX;
    let cursorY = cardY + 46;

    ctx.fillStyle = palette.accent;
    ctx.font = '700 22px "Hind Siliguri", sans-serif';
    ctx.textBaseline = 'alphabetic';
    const cleanDate = dateLabel.split('·')[0]?.trim() || dateLabel;
    ctx.fillText(`গনকথা.কম  ·  ${cleanDate}`, textStartX, cursorY);

    // 6. Main Bengali Headline
    cursorY += 58;
    const maxTextWidth = photoWidth - textPaddingX * 2;
    const fontSize = activeHeadlineSize;
    const lineHeight = Math.round(fontSize * 1.42);
    const cardBottomTextY = cardY + cardHeight - 28;
    const availableHeadlineHeight = Math.max(
      lineHeight,
      cardBottomTextY - 36 - cursorY
    );
    const maxLines = Math.max(
      2,
      Math.floor(availableHeadlineHeight / lineHeight) + 1
    );

    ctx.fillStyle = palette.headline;
    ctx.font = `800 ${fontSize}px "Noto Serif Bengali", Georgia, serif`;
    const lines = wrapTextLines(ctx, headline, maxTextWidth, maxLines);

    lines.forEach((line, idx) => {
      ctx.fillText(line, textStartX, cursorY + idx * lineHeight);
    });

    // Subtle Bottom Editorial Note inside Card
    ctx.fillStyle = palette.subtext;
    ctx.font = '600 21px "Hind Siliguri", sans-serif';
    ctx.fillText(
      'বিস্তারিত পড়তে ভিজিট করুন: www.gonokotha.com',
      textStartX,
      cardBottomTextY
    );

    // 7. Bottom Masthead Footer Strip
    const footerY = height - footerHeight;
    ctx.fillStyle = palette.footerBg;
    ctx.fillRect(0, footerY, width, footerHeight);

    ctx.fillStyle = palette.footerText;
    ctx.font = '700 25px "Hind Siliguri", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'গনকথা.কম  |  সত্যের কথা সবার আগে',
      margin,
      footerY + footerHeight / 2
    );

    ctx.font = '500 21px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(
      'বিস্তারিত সংবাদ প্রথম কমেন্টে',
      width - margin,
      footerY + footerHeight / 2
    );
    ctx.textAlign = 'left';

    setIsRendering(false);
  }, [
    activeHeadlineSize,
    aspect,
    categoryLabel,
    dateLabel,
    headline,
    imageUrl,
    theme,
  ]);

  useEffect(() => {
    void drawPhotocard();
  }, [drawPhotocard]);

  const handleLocalImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `gonokotha-photocard-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      setRenderError(
        'বাহ্যিক ছবির লিংক নিরাপত্তার কারণে ডাউনলোড করা যাচ্ছে না। অনুগ্রহ করে নিচ থেকে ডিভাইসের ছবি বাছাই করুন।'
      );
    }
  };

  const handleCopyFacebookCaption = async () => {
    const caption = `${headline.trim()}\n\nবিস্তারিত পড়ুন গনকথা.কম-এ: ${window.location.origin}\n\n#গনকথা #${categoryLabel.replace(/\s+/g, '')} #বাংলাদেশ #সংবাদ`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2400);
    } catch {
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2400);
    }
  };

  const handlePickerCategoryChange = (nextCat: CategoryId) => {
    setSelectedPickerCategory(nextCat);
    const matching =
      nextCat === 'all'
        ? articles
        : articles.filter((a) => a.category === nextCat);
    if (matching.length > 0) {
      applyArticleToPhotocard(matching[0]);
    } else {
      setSelectedArticleId('');
      const catMeta = CATEGORIES.find((c) => c.id === nextCat);
      if (catMeta) {
        setCategoryLabel(catMeta.label);
        setIsCustomCategory(false);
      }
    }
  };

  const handlePickerArticleChange = (articleId: string) => {
    if (!articleId) {
      setSelectedArticleId('');
      return;
    }
    const found = articles.find((a) => a.id === articleId);
    if (found) {
      applyArticleToPhotocard(found);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left 5 Cols: Photocard Controls */}
      <div className="lg:col-span-5 p-6 bg-white dark:bg-[#1A0F11] border border-[#F1D2D2] dark:border-[#422024] rounded-sm space-y-5">
        <div className="pb-3 border-b border-[#F1D2D2] dark:border-[#422024]">
          <h2 className="font-serif text-xl font-bold text-[#1A1111] dark:text-[#FAF0F0]">
            ফেসবুক ফটোকার্ড স্টুডিও
          </h2>
          <p className="text-xs text-[#5E4B4B] dark:text-[#C7A9A9] mt-1">
            ফটোকার্ড সাজিয়ে PNG ডাউনলোড করুন এবং ফেসবুক পেজে পোস্ট করুন।
          </p>
        </div>

        {/* Auto-fill from Any Category & Published News */}
        {articles.length > 0 && (
          <div className="p-3.5 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                সংবাদ থেকে অটো পূরণ
              </span>
              <span className="text-[11px] text-[#B91C1C] dark:text-[#F87171] font-medium">
                সব বিভাগ ({toBengaliDigits(filteredArticles.length)}টি)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="pc-picker-category"
                  className="block text-[11px] font-medium text-[#5E4B4B] dark:text-[#C7A9A9] mb-1"
                >
                  বিভাগ অনুযায়ী খুঁজুন
                </label>
                <select
                  id="pc-picker-category"
                  value={selectedPickerCategory}
                  onChange={(e) =>
                    handlePickerCategoryChange(e.target.value as CategoryId)
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                >
                  <option value="all">সব বিভাগ</option>
                  {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pc-picker-article"
                  className="block text-[11px] font-medium text-[#5E4B4B] dark:text-[#C7A9A9] mb-1"
                >
                  খবর বাছাই (অটো সেট হবে)
                </label>
                <select
                  id="pc-picker-article"
                  value={selectedArticleId}
                  onChange={(e) => handlePickerArticleChange(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                >
                  <option value="">-- সংবাদ নির্বাচন করুন --</option>
                  {filteredArticles.map((art) => (
                    <option key={art.id} value={art.id}>
                      [{art.categoryLabel}] {art.headline.slice(0, 48)}
                      {art.headline.length > 48 ? '...' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Aspect Ratio & Theme */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5">
              ফটোকার্ড মাপ
            </span>
            <div className="flex gap-1 p-1 bg-[#FCE8E8] dark:bg-[#291518] rounded-sm">
              <button
                type="button"
                onClick={() => setAspect('square')}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                  aspect === 'square'
                    ? 'bg-[#B91C1C] text-white shadow-xs'
                    : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
                }`}
              >
                ১:১ বর্গাকার
              </button>
              <button
                type="button"
                onClick={() => setAspect('portrait')}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                  aspect === 'portrait'
                    ? 'bg-[#B91C1C] text-white shadow-xs'
                    : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
                }`}
              >
                ৪:৫ লম্বাটে
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5">
              ডিজাইন থিম
            </span>
            <div className="flex gap-1 p-1 bg-[#FCE8E8] dark:bg-[#291518] rounded-sm">
              {(
                [
                  { id: 'classic', label: 'লাল ক্লাসিক' },
                  { id: 'light', label: 'সাদা' },
                  { id: 'dark', label: 'ডার্ক' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                    theme === t.id
                      ? 'bg-[#B91C1C] text-white shadow-xs'
                      : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Category & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="pc-category"
              className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
            >
              কার্ডের বিভাগ ব্যাজ
            </label>
            <select
              id="pc-category"
              value={
                isCustomCategory ||
                !PHOTOCARD_CATEGORY_LABELS.includes(categoryLabel)
                  ? '__custom__'
                  : categoryLabel
              }
              onChange={(e) => {
                if (e.target.value === '__custom__') {
                  setIsCustomCategory(true);
                } else {
                  setIsCustomCategory(false);
                  setCategoryLabel(e.target.value);
                }
              }}
              className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
            >
              {PHOTOCARD_CATEGORY_LABELS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
              <option value="__custom__">অন্যান্য (নিজে লিখুন)</option>
            </select>
            {(isCustomCategory ||
              !PHOTOCARD_CATEGORY_LABELS.includes(categoryLabel)) && (
              <input
                type="text"
                aria-label="কাস্টম বিভাগের নাম"
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                placeholder="বিভাগের নাম লিখুন..."
                className="mt-2 w-full px-3 py-1.5 text-xs bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
              />
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="pc-date"
                className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]"
              >
                দিন ও তারিখ
              </label>
              {autoDate ? (
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  অটো চালু
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAutoDate(true);
                    setDateLabel(formatBengaliDayAndDate());
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>অটো দিন ও তারিখ</span>
                </button>
              )}
            </div>
            <input
              id="pc-date"
              type="text"
              value={dateLabel}
              onChange={(e) => {
                setAutoDate(false);
                setDateLabel(e.target.value);
              }}
              className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
            />
          </div>
        </div>

        {/* Headline */}
        <div>
          <label
            htmlFor="pc-headline"
            className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
          >
            ফটোকার্ড শিরোনাম
          </label>
          <textarea
            id="pc-headline"
            rows={3}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
          />
        </div>

        {/* Headline Font Size Control */}
        <div className="p-3.5 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pc-font-size"
              className="text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]"
            >
              লেখার আকার (ছোট–বড়)
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] tabular-nums">
                {toBengaliDigits(activeHeadlineSize)} px
              </span>
              {customHeadlineSize !== null && (
                <button
                  type="button"
                  onClick={() => setCustomHeadlineSize(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0] cursor-pointer"
                  title="ডিফল্ট আকারে ফিরে যান"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ডিফল্ট</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                setCustomHeadlineSize(
                  Math.max(MIN_HEADLINE_SIZE, activeHeadlineSize - 2)
                )
              }
              disabled={activeHeadlineSize <= MIN_HEADLINE_SIZE}
              aria-label="লেখা ছোট করুন"
              className="p-1.5 border border-[#E5BABA] dark:border-[#4B2328] bg-white dark:bg-[#140C0D] text-[#1A1111] dark:text-[#FAF0F0] rounded-sm hover:bg-[#FCE8E8] dark:hover:bg-[#291518] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <input
              id="pc-font-size"
              type="range"
              min={MIN_HEADLINE_SIZE}
              max={MAX_HEADLINE_SIZE}
              step={2}
              value={activeHeadlineSize}
              onChange={(e) => setCustomHeadlineSize(Number(e.target.value))}
              className="flex-1 accent-[#B91C1C] cursor-pointer"
            />

            <button
              type="button"
              onClick={() =>
                setCustomHeadlineSize(
                  Math.min(MAX_HEADLINE_SIZE, activeHeadlineSize + 2)
                )
              }
              disabled={activeHeadlineSize >= MAX_HEADLINE_SIZE}
              aria-label="লেখা বড় করুন"
              className="p-1.5 border border-[#E5BABA] dark:border-[#4B2328] bg-white dark:bg-[#140C0D] text-[#1A1111] dark:text-[#FAF0F0] rounded-sm hover:bg-[#FCE8E8] dark:hover:bg-[#291518] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { label: 'ছোট', size: 34 },
              { label: 'মাঝারি', size: defaultHeadlineSize },
              { label: 'বড়', size: 62 },
            ].map((preset) => {
              const isSelected = activeHeadlineSize === preset.size;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setCustomHeadlineSize(
                      preset.size === defaultHeadlineSize ? null : preset.size
                    )
                  }
                  className={`flex-1 py-1 px-2 text-[11px] font-medium rounded-xs border transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
                      : 'bg-white dark:bg-[#140C0D] border-[#F1D2D2] dark:border-[#422024] text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Image Selection for Photocard */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
            ফটোকার্ডের ছবি
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="pc-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleLocalImageSelect}
              className="sr-only"
            />
            <label
              htmlFor="pc-file-input"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-sm transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ডিভাইস থেকে ছবি নিন</span>
            </label>
            <button
              type="button"
              onClick={() => void drawPhotocard()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E5BABA] dark:border-[#4B2328] text-[#1A1111] dark:text-[#FAF0F0] rounded-sm hover:bg-[#FDF2F2] dark:hover:bg-[#291518] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>রিফ্রেশ</span>
            </button>
          </div>
          <input
            type="text"
            aria-label="ছবির লিংক"
            value={
              imageUrl.startsWith('data:') || imageUrl.startsWith('media://')
                ? ''
                : imageUrl
            }
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="অথবা ছবির লিংক (/uploads/... বা https://...)"
            className="w-full px-3 py-2 text-xs bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
          />
        </div>

        {renderError && (
          <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
            {renderError}
          </p>
        )}

        {/* Export Actions */}
        <div className="pt-3 border-t border-[#F1D2D2] dark:border-[#422024] flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isRendering}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>ফটোকার্ড ডাউনলোড (PNG)</span>
          </button>

          <button
            type="button"
            onClick={handleCopyFacebookCaption}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#B91C1C] dark:border-[#F87171] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-semibold rounded-sm hover:bg-[#FDF2F2] dark:hover:bg-[#291518] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedCaption ? (
              <>
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>ক্যাপশন কপি হয়েছে</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>ফেসবুক ক্যাপশন কপি</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right 7 Cols: Live High-Res Preview */}
      <div className="lg:col-span-7 p-5 sm:p-6 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E5BABA] dark:border-[#4B2328]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
            <ImageIcon className="w-4 h-4 text-[#B91C1C] dark:text-[#F87171]" />
            <span>লাইভ প্রিভিউ ({aspect === 'square' ? '১০৮০×১০৮০' : '১০৮০×১৩৫০'} px)</span>
          </div>
          {isRendering && (
            <span className="text-xs text-[#5E4B4B] dark:text-[#C7A9A9]">
              তৈরি হচ্ছে...
            </span>
          )}
        </div>

        <div className="w-full max-w-[540px] mx-auto">
          <canvas
            ref={canvasRef}
            className="w-full h-auto block rounded-sm shadow-md border border-[#E5BABA] dark:border-[#422024]"
          />
        </div>
      </div>
    </div>
  );
};
