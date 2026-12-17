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
type CardTheme = 'classic' | 'crimson' | 'light';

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
  const [photoCredit, setPhotoCredit] = useState('ছবি: গনকথা');
  const [customHeadlineSize, setCustomHeadlineSize] = useState<number | null>(
    null
  );
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [renderError, setRenderError] = useState('');
  const [isRendering, setIsRendering] = useState(false);

  const defaultHeadlineSize = aspect === 'square' ? 54 : 60;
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
      theme === 'crimson'
        ? {
            panelTop: '#4C0910',
            panelBottom: '#2B0408',
            headline: '#FFFFFF',
            accent: '#DC2626',
            accentDark: '#991B1B',
            creditText: '#FDE047',
            footerLeft: '#2B0408',
            footerMid: '#991B1B',
            footerRight: '#DC2626',
            footerText: '#FFFFFF',
            watermarkAlpha: 0.08,
          }
        : theme === 'light'
        ? {
            panelTop: '#FFFDFD',
            panelBottom: '#FDF2F2',
            headline: '#1A1111',
            accent: '#B91C1C',
            accentDark: '#7F1D1D',
            creditText: '#7F1D1D',
            footerLeft: '#7F1D1D',
            footerMid: '#991B1B',
            footerRight: '#DC2626',
            footerText: '#FFFFFF',
            watermarkAlpha: 0.06,
          }
        : {
            panelTop: '#061B38',
            panelBottom: '#041227',
            headline: '#FFFFFF',
            accent: '#C8102E',
            accentDark: '#991B1B',
            creditText: '#FACC15',
            footerLeft: '#1A1A36',
            footerMid: '#88132B',
            footerRight: '#D3122A',
            footerText: '#FFFFFF',
            watermarkAlpha: 0.07,
          };

    // Layout geometry matching edge-to-edge TV broadcast photocard
    const photoHeight = aspect === 'square' ? 600 : 760;
    const footerHeight = 68;
    const dividerHeight = 7;
    const panelY = photoHeight;
    const panelHeight = height - panelY - footerHeight;

    // 1. Edge-to-edge Full-Bleed Top Photograph
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 0, width, photoHeight);

    if (imageUrl) {
      try {
        const effectiveSrc = isMediaReference(imageUrl)
          ? getCachedMediaUrl(imageUrl) ?? (await resolveMediaUrl(imageUrl))
          : imageUrl;
        if (!effectiveSrc) {
          throw new Error('Media image not found');
        }
        const photoImg = await loadImage(effectiveSrc);
        drawCoverImage(ctx, photoImg, 0, 0, width, photoHeight);
      } catch {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(0, 0, width, photoHeight);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 26px "Hind Siliguri", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          'ছবি লোড হয়নি — ডিভাইস থেকে ছবি আপলোড করুন',
          width / 2,
          photoHeight / 2
        );
        ctx.textAlign = 'left';
      }
    }

    // Subtle top-right & bottom dark vignette for crisp logo/badge readability
    const topVignette = ctx.createLinearGradient(0, 0, 0, 140);
    topVignette.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    topVignette.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topVignette;
    ctx.fillRect(0, 0, width, 140);

    const bottomVignette = ctx.createLinearGradient(
      0,
      photoHeight - 110,
      0,
      photoHeight
    );
    bottomVignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomVignette.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    ctx.fillStyle = bottomVignette;
    ctx.fillRect(0, photoHeight - 110, width, 110);
    ctx.restore();

    // 2. Top-Left Category Tag (when selected)
    const catText = categoryLabel.trim();
    if (catText && catText !== 'সর্বশেষ') {
      ctx.save();
      ctx.font = '700 23px "Hind Siliguri", sans-serif';
      const padX = 20;
      const boxW = ctx.measureText(catText).width + padX * 2;
      const boxH = 42;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(28, 28, boxW, boxH);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(catText, 28 + padX, 28 + boxH / 2 + 1);
      ctx.restore();
    }

    // 3. Top-Right Brand Mark (Circular Emblem + গনকথা.কম Wordmark)
    let loadedLogoImg: HTMLImageElement | null = null;
    try {
      loadedLogoImg = await loadImage(LOGO_URL);
      ctx.save();
      const logoRadius = 40;
      const logoCenterX = width - 84;
      const logoCenterY = 66;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;

      ctx.beginPath();
      ctx.arc(logoCenterX, logoCenterY, logoRadius + 3, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.arc(logoCenterX, logoCenterY, logoRadius, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        loadedLogoImg,
        logoCenterX - logoRadius,
        logoCenterY - logoRadius,
        logoRadius * 2,
        logoRadius * 2
      );
      ctx.restore();

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 21px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('গনকথা.কম', logoCenterX, logoCenterY + logoRadius + 9);
      ctx.restore();
    } catch {
      // Ignore if logo fails to load
    }

    // 4. Lower Broadcast Headline Panel with Soft Logo Watermark
    const panelGrad = ctx.createLinearGradient(
      0,
      panelY,
      0,
      panelY + panelHeight
    );
    panelGrad.addColorStop(0, palette.panelTop);
    panelGrad.addColorStop(1, palette.panelBottom);
    ctx.fillStyle = panelGrad;
    ctx.fillRect(0, panelY, width, panelHeight);

    if (loadedLogoImg) {
      ctx.save();
      ctx.globalAlpha = palette.watermarkAlpha;
      const wmSize = Math.min(panelHeight * 0.92, 370);
      const wmX = (width - wmSize) / 2;
      const wmY = panelY + (panelHeight - wmSize) / 2 + 8;
      ctx.beginPath();
      ctx.arc(
        width / 2,
        panelY + panelHeight / 2 + 8,
        wmSize / 2,
        0,
        Math.PI * 2
      );
      ctx.clip();
      ctx.drawImage(loadedLogoImg, wmX, wmY, wmSize, wmSize);
      ctx.restore();
    }

    // 5. Full-Width Crimson Divider Line + Centered "| বিস্তারিত কমেন্টে > |" Tab
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, photoHeight - Math.floor(dividerHeight / 2), width, dividerHeight);

    ctx.save();
    const tabH = 42;
    const tabY = photoHeight - tabH / 2;
    const leftText = '| বিস্তারিত কমেন্টে';
    ctx.font = '600 21px "Hind Siliguri", sans-serif';
    const leftW = ctx.measureText(leftText).width + 32;
    const rightW = 46;
    const totalTabW = leftW + rightW;
    const tabX = (width - totalTabW) / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(tabX, tabY, leftW, tabH);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(tabX + leftW, tabY, rightW, tabH);

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(tabX, tabY, totalTabW, tabH);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(leftText, tabX + leftW / 2, tabY + tabH / 2 + 1);

    // Draw crisp chevron >| inside right white box
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = tabX + leftW + rightW / 2 - 4;
    const cy = tabY + tabH / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 7);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx - 5, cy + 7);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 9);
    ctx.lineTo(cx + 10, cy + 9);
    ctx.stroke();
    ctx.restore();

    // 6. Top-Right Photo Credit below Divider (like "ছবি: ইন্ডিপেনডেন্ট")
    const creditClean = photoCredit.trim();
    if (creditClean) {
      ctx.save();
      ctx.fillStyle = palette.creditText;
      ctx.font = '600 18px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(creditClean, width - 28, panelY + 18);
      ctx.restore();
    }

    // 7. Bold Centered Bengali Headline inside Lower Panel
    ctx.save();
    const maxTextWidth = width - 110;
    const fontSize = activeHeadlineSize;
    const lineHeight = Math.round(fontSize * 1.38);
    const headlineZoneTop = panelY + 56;
    const headlineZoneBottom = panelY + panelHeight - 24;
    const availableHeight = Math.max(lineHeight, headlineZoneBottom - headlineZoneTop);
    const maxLines = Math.max(
      2,
      Math.min(4, Math.floor(availableHeight / lineHeight))
    );

    ctx.fillStyle = palette.headline;
    ctx.font = `800 ${fontSize}px "Noto Serif Bengali", "Hind Siliguri", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const lines = wrapTextLines(ctx, headline, maxTextWidth, maxLines);

    const totalBlockHeight = lines.length * lineHeight;
    const firstBaselineY =
      headlineZoneTop +
      (availableHeight - totalBlockHeight) / 2 +
      fontSize * 0.88;

    lines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, firstBaselineY + idx * lineHeight);
    });
    ctx.restore();

    // 8. Bottom Gradient Footer Bar (Date left · Social Handle center · Domain right)
    const footerY = height - footerHeight;
    const footerGrad = ctx.createLinearGradient(0, footerY, width, footerY);
    footerGrad.addColorStop(0, palette.footerLeft);
    footerGrad.addColorStop(0.45, palette.footerMid);
    footerGrad.addColorStop(1, palette.footerRight);
    ctx.fillStyle = footerGrad;
    ctx.fillRect(0, footerY, width, footerHeight);

    // Subtle top hairline on footer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, footerY, width, 1.5);

    const footerMidY = footerY + footerHeight / 2;

    // Left: Date (with Bengali Day & Date)
    ctx.save();
    ctx.fillStyle = palette.footerText;
    ctx.font = '500 20px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const cleanDate = dateLabel.split('·')[0]?.trim() || dateLabel;
    ctx.fillText(cleanDate, 28, footerMidY + 1);
    ctx.restore();

    // Center: Social Badges + /গনকথা.কম
    ctx.save();
    const handleText = '/gonokotha.com';
    ctx.font = '600 21px "Hind Siliguri", sans-serif';
    const handleWidth = ctx.measureText(handleText).width;
    const badgeCount = 3;
    const badgeRadius = 12;
    const badgeGap = 6;
    const badgesWidth =
      badgeCount * (badgeRadius * 2) + (badgeCount - 1) * badgeGap;
    const groupWidth = badgesWidth + 10 + handleWidth;
    let cursorX = width / 2 - groupWidth / 2 + 20;

    // Badge 1: Facebook 'f'
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cursorX + badgeRadius, footerMidY, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.footerMid;
    ctx.font = '800 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('f', cursorX + badgeRadius, footerMidY + 1);
    cursorX += badgeRadius * 2 + badgeGap;

    // Badge 2: YouTube play triangle
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cursorX + badgeRadius, footerMidY, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.footerMid;
    ctx.beginPath();
    ctx.moveTo(cursorX + badgeRadius - 3, footerMidY - 5);
    ctx.lineTo(cursorX + badgeRadius + 6, footerMidY);
    ctx.lineTo(cursorX + badgeRadius - 3, footerMidY + 5);
    ctx.closePath();
    ctx.fill();
    cursorX += badgeRadius * 2 + badgeGap;

    // Badge 3: Web / Share globe ring
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cursorX + badgeRadius, footerMidY, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.footerMid;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cursorX + badgeRadius, footerMidY, 6, 0, Math.PI * 2);
    ctx.stroke();
    cursorX += badgeRadius * 2 + 10;

    ctx.fillStyle = palette.footerText;
    ctx.font = '600 21px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(handleText, cursorX, footerMidY + 1);
    ctx.restore();

    // Right: Website Domain
    ctx.save();
    ctx.fillStyle = palette.footerText;
    ctx.font = '700 21px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('www.gonokotha.com', width - 28, footerMidY + 1);
    ctx.restore();

    setIsRendering(false);
  }, [
    activeHeadlineSize,
    aspect,
    categoryLabel,
    dateLabel,
    headline,
    imageUrl,
    photoCredit,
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
      <div className="lg:col-span-5 p-6 bg-[#FAF8F3] dark:bg-[#1A1917] border border-[#DDD8CC] dark:border-[#2C2A25] rounded-sm space-y-5">
        <div className="pb-3 border-b border-[#DDD8CC] dark:border-[#2C2A25]">
          <h2 className="font-serif text-xl font-bold text-[#111110] dark:text-[#F2F0EB]">
            ফেসবুক ফটোকার্ড স্টুডিও
          </h2>
          <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-1">
            ফটোকার্ড সাজিয়ে PNG ডাউনলোড করুন এবং ফেসবুক পেজে পোস্ট করুন।
          </p>
        </div>

        {/* Auto-fill from Any Category & Published News */}
        {articles.length > 0 && (
          <div className="p-3.5 bg-[#EFECE4] dark:bg-[#1B1A17] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]">
                সংবাদ থেকে অটো পূরণ
              </span>
              <span className="text-[11px] text-[#991B1B] dark:text-[#F87171] font-medium">
                সব বিভাগ ({toBengaliDigits(filteredArticles.length)}টি)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="pc-picker-category"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A8A29E] mb-1"
                >
                  বিভাগ অনুযায়ী খুঁজুন
                </label>
                <select
                  id="pc-picker-category"
                  value={selectedPickerCategory}
                  onChange={(e) =>
                    handlePickerCategoryChange(e.target.value as CategoryId)
                  }
                  className="w-full px-2.5 py-2 text-xs bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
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
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A8A29E] mb-1"
                >
                  খবর বাছাই (অটো সেট হবে)
                </label>
                <select
                  id="pc-picker-article"
                  value={selectedArticleId}
                  onChange={(e) => handlePickerArticleChange(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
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
            <span className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB] mb-1.5">
              ফটোকার্ড মাপ
            </span>
            <div className="flex gap-1 p-1 bg-[#E7E3D8] dark:bg-[#262420] rounded-sm">
              <button
                type="button"
                onClick={() => setAspect('square')}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                  aspect === 'square'
                    ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
                }`}
              >
                ১:১ বর্গাকার
              </button>
              <button
                type="button"
                onClick={() => setAspect('portrait')}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                  aspect === 'portrait'
                    ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
                }`}
              >
                ৪:৫ লম্বাটে
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB] mb-1.5">
              ডিজাইন থিম
            </span>
            <div className="flex gap-1 p-1 bg-[#E7E3D8] dark:bg-[#262420] rounded-sm">
              {(
                [
                  { id: 'classic', label: 'নেভি-লাল' },
                  { id: 'crimson', label: 'গাঢ় লাল' },
                  { id: 'light', label: 'সাদা' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-xs cursor-pointer whitespace-nowrap transition-colors ${
                    theme === t.id
                      ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110] shadow-xs'
                      : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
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
              className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB] mb-1.5"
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
              className="w-full px-3 py-2 text-sm bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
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
                className="mt-2 w-full px-3 py-1.5 text-xs bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
              />
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="pc-date"
                className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]"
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
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#991B1B] dark:text-[#F87171] hover:underline cursor-pointer"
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
              className="w-full px-3 py-2 text-sm bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
            />
          </div>
        </div>

        {/* Headline & Photo Credit */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="pc-headline"
              className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB] mb-1.5"
            >
              ফটোকার্ড শিরোনাম
            </label>
            <textarea
              id="pc-headline"
              rows={3}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
            />
          </div>

          <div>
            <label
              htmlFor="pc-credit"
              className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB] mb-1"
            >
              ছবির ক্রেডিট (ঐচ্ছিক)
            </label>
            <input
              id="pc-credit"
              type="text"
              value={photoCredit}
              onChange={(e) => setPhotoCredit(e.target.value)}
              placeholder="ছবি: গনকথা"
              className="w-full px-3 py-1.5 text-xs bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
            />
          </div>
        </div>

        {/* Headline Font Size Control */}
        <div className="p-3.5 bg-[#EFECE4] dark:bg-[#1B1A17] border border-[#DDD8CC] dark:border-[#2C2A25] rounded-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pc-font-size"
              className="text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]"
            >
              লেখার আকার (ছোট–বড়)
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#991B1B] dark:text-[#F87171] tabular-nums">
                {toBengaliDigits(activeHeadlineSize)} px
              </span>
              {customHeadlineSize !== null && (
                <button
                  type="button"
                  onClick={() => setCustomHeadlineSize(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] cursor-pointer"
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
              className="p-1.5 border border-[#C9C3B5] dark:border-[#3A3730] bg-[#FFFDF9] dark:bg-[#121211] text-[#111110] dark:text-[#F2F0EB] rounded-sm hover:bg-[#E7E3D8] dark:hover:bg-[#262420] disabled:opacity-40 cursor-pointer"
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
              className="flex-1 accent-[#991B1B] cursor-pointer"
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
              className="p-1.5 border border-[#C9C3B5] dark:border-[#3A3730] bg-[#FFFDF9] dark:bg-[#121211] text-[#111110] dark:text-[#F2F0EB] rounded-sm hover:bg-[#E7E3D8] dark:hover:bg-[#262420] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { label: 'ছোট', size: 38 },
              { label: 'মাঝারি', size: defaultHeadlineSize },
              { label: 'বড়', size: 68 },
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
                      ? 'bg-[#111110] border-[#111110] text-white dark:bg-[#F2F0EB] dark:border-[#F2F0EB] dark:text-[#111110]'
                      : 'bg-[#FFFDF9] dark:bg-[#121211] border-[#DDD8CC] dark:border-[#2C2A25] text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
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
          <span className="block text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]">
            ফটোকার্ডের ছবি
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="pc-file-input"
              type="file"
              accept="image/*"
              onChange={handleLocalImageSelect}
              className="sr-only"
            />
            <label
              htmlFor="pc-file-input"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white rounded-sm transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>ডিভাইস থেকে ছবি নিন</span>
            </label>
            <button
              type="button"
              onClick={() => void drawPhotocard()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#C9C3B5] dark:border-[#3A3730] text-[#111110] dark:text-[#F2F0EB] rounded-sm hover:bg-[#EFECE4] dark:hover:bg-[#262420] cursor-pointer"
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
            className="w-full px-3 py-2 text-xs bg-[#FFFDF9] dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB]"
          />
        </div>

        {renderError && (
          <p className="text-xs text-[#991B1B] dark:text-[#F87171]">
            {renderError}
          </p>
        )}

        {/* Export Actions */}
        <div className="pt-3 border-t border-[#DDD8CC] dark:border-[#2C2A25] flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isRendering}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>ফটোকার্ড ডাউনলোড (PNG)</span>
          </button>

          <button
            type="button"
            onClick={handleCopyFacebookCaption}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#111110] dark:border-[#D6D3CD] text-[#111110] dark:text-[#F2F0EB] text-xs font-semibold rounded-sm hover:bg-[#EFECE4] dark:hover:bg-[#262420] transition-colors cursor-pointer whitespace-nowrap"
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
      <div className="lg:col-span-7 p-5 sm:p-6 bg-[#EFECE4] dark:bg-[#1B1A17] border border-[#DDD8CC] dark:border-[#2C2A25] rounded-sm">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#C9C3B5] dark:border-[#3A3730]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111110] dark:text-[#F2F0EB]">
            <ImageIcon className="w-4 h-4 text-[#991B1B] dark:text-[#F87171]" />
            <span>লাইভ প্রিভিউ ({aspect === 'square' ? '১০৮০×১০৮০' : '১০৮০×১৩৫০'} px)</span>
          </div>
          {isRendering && (
            <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
              তৈরি হচ্ছে...
            </span>
          )}
        </div>

        <div className="w-full max-w-[540px] mx-auto">
          <canvas
            ref={canvasRef}
            className="w-full h-auto block rounded-sm shadow-md border border-[#C9C3B5] dark:border-[#3A3730]"
          />
        </div>
      </div>
    </div>
  );
};
