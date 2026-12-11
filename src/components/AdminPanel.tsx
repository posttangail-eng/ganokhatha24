import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Plus,
  Server,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth, googleProvider, storage } from '../firebase';
import { CATEGORIES, NEWS_ARTICLES } from '../data/newsData';
import {
  ArticleInput,
  PRIMARY_ADMIN_EMAIL,
  createArticle,
  deleteArticle,
  estimateReadTimeBengali,
  fetchAllArticlesForAdmin,
  formatCurrentBengaliDateTime,
  seedStarterArticlesToFirestore,
  updateArticle,
} from '../services/newsService';
import { CategoryId, NewsArticle } from '../types/news';
import {
  getCachedMediaUrl,
  isMediaReference,
  resolveMediaUrl,
  uploadMediaToFirestore,
} from '../services/mediaService';
import {
  detectImageUrlIssue,
  getNewsImageCandidates,
  normalizeNewsImageUrl,
} from '../utils/imageUrl';
import { PhotocardDraft, PhotocardStudio } from './PhotocardStudio';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  onBack: () => void;
  onArticlesChanged: () => Promise<void>;
}

const PRESET_IMAGES = [
  {
    label: 'ঢাকা মেট্রোরেল',
    url: '/src/assets/images/lead_dhaka_metro_infrastructure_1796452520893.jpg',
  },
  {
    label: 'চট্টগ্রাম বন্দর',
    url: '/src/assets/images/econ_port_trade_chattogram_1796452520841.jpg',
  },
  {
    label: 'প্রযুক্তি ল্যাব',
    url: '/src/assets/images/tech_semiconductor_lab_1796452521184.jpg',
  },
  {
    label: 'আন্তর্জাতিক সম্মেলন',
    url: '/src/assets/images/intl_global_summit_diplomacy_1796452520976.jpg',
  },
  {
    label: 'সাহিত্য ও বই',
    url: '/src/assets/images/culture_ekushey_books_heritage_1796452521702.jpg',
  },
  {
    label: 'ক্রিকেট স্টেডিয়াম',
    url: '/src/assets/images/sports_cricket_stadium_floodlights_1796452522456.jpg',
  },
];

const POSTABLE_CATEGORIES = CATEGORIES.filter(
  (c): c is { id: Exclude<CategoryId, 'all'>; label: string } => c.id !== 'all'
);

const INITIAL_FORM = {
  category: 'bangladesh' as Exclude<CategoryId, 'all'>,
  tier: 'standard' as NewsArticle['tier'],
  headline: '',
  deck: '',
  author: 'রাসেল সিকদার',
  authorRole: 'সম্পাদক, গনকথা.কম',
  dateline: 'ঢাকা',
  imageUrl: '',
  imageCaption: '',
  pullQuote: '',
  bodyText: '',
  isBreaking: true,
  status: 'published' as 'published' | 'draft',
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  authReady,
  isAdmin,
  onBack,
  onArticlesChanged,
}) => {
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingReadCount, setEditingReadCount] = useState<number>(1);
  const [adminArticles, setAdminArticles] = useState<NewsArticle[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewCandidateIndex, setPreviewCandidateIndex] = useState(0);
  const [previewLoadError, setPreviewLoadError] = useState(false);
  const [imageUploadFeedback, setImageUploadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showHostingHelper?: boolean;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'publish' | 'photocard' | 'cpanel'>('publish');
  const [downloadingZipType, setDownloadingZipType] = useState<
    'cpanel' | 'source' | null
  >(null);
  const [zipFeedback, setZipFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [readyZipDownload, setReadyZipDownload] = useState<{
    url: string;
    filename: string;
  } | null>(null);
  const [photocardDraft, setPhotocardDraft] = useState<PhotocardDraft>({
    headline: '',
    categoryLabel: 'বাংলাদেশ',
    publishedAt: formatCurrentBengaliDateTime(),
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const photocardArticles = useMemo(() => {
    const seen = new Set(adminArticles.map((a) => a.id));
    const fallback = NEWS_ARTICLES.filter((a) => !seen.has(a.id));
    return [...adminArticles, ...fallback];
  }, [adminArticles]);

  const loadAdminList = async () => {
    if (!isAdmin) return;
    setLoadingList(true);
    try {
      const list = await fetchAllArticlesForAdmin();
      setAdminArticles(list);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'সংবাদ তালিকা লোড করতে সমস্যা হয়েছে।',
      });
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminList();
    } else {
      setAdminArticles([]);
    }
  }, [authReady, isAdmin]);

  const [resolvedPreviewSrc, setResolvedPreviewSrc] = useState<string | undefined>(
    () => getCachedMediaUrl(form.imageUrl)
  );

  useEffect(() => {
    let cancelled = false;
    const raw = form.imageUrl.trim();
    if (!raw) {
      setResolvedPreviewSrc(undefined);
      return;
    }
    if (!isMediaReference(raw)) {
      setResolvedPreviewSrc(raw);
      return;
    }
    const cached = getCachedMediaUrl(raw);
    if (cached) {
      setResolvedPreviewSrc(cached);
      return;
    }
    setResolvedPreviewSrc(undefined);
    void resolveMediaUrl(raw).then((dataUrl) => {
      if (!cancelled) {
        setResolvedPreviewSrc(dataUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [form.imageUrl]);

  const previewCandidates = useMemo(
    () => getNewsImageCandidates(resolvedPreviewSrc),
    [resolvedPreviewSrc]
  );

  const imageUrlIssue = useMemo(() => {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : undefined;
    return detectImageUrlIssue(form.imageUrl, host);
  }, [form.imageUrl]);

  useEffect(() => {
    setPreviewCandidateIndex(0);
    setPreviewLoadError(false);
  }, [form.imageUrl, resolvedPreviewSrc]);

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? `লগইন সম্পন্ন হয়নি: ${err.message}`
            : 'Google লগইন সম্পন্ন হয়নি।',
      });
    }
  };

  const handleSignOut = async () => {
    setFeedback(null);
    await signOut(auth);
  };

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setEditingId(null);
    setEditingReadCount(1);
    setImageUploadFeedback(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const compressImageIfNeeded = async (
    file: File
  ): Promise<{ blob: Blob; mimeType: string }> => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      throw new Error('শুধুমাত্র JPG, PNG, WebP অথবা GIF ছবি আপলোড করা যাবে।');
    }
    if (file.type === 'image/gif' || file.size <= 900 * 1024) {
      return { blob: file, mimeType: file.type };
    }

    const bitmap = await createImageBitmap(file);
    const maxWidth = 1400;
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const targetW = Math.round(bitmap.width * scale);
    const targetH = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return { blob: file, mimeType: file.type };
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.84)
    );
    if (!compressed) {
      return { blob: file, mimeType: file.type };
    }
    return { blob: compressed, mimeType: 'image/jpeg' };
  };

  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (file.size > 12 * 1024 * 1024) {
      setImageUploadFeedback({
        type: 'error',
        message: 'ছবির আকার ১২ মেগাবাইটের কম হতে হবে।',
      });
      return;
    }

    setUploadingImage(true);
    setFeedback(null);
    setImageUploadFeedback(null);

    try {
      const { blob, mimeType } = await compressImageIfNeeded(file);
      const idToken = await user.getIdToken();
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      const isStaticHost =
        host.endsWith('.vercel.app') || host.endsWith('.netlify.app');

      let uploadedUrl = '';

      if (!isStaticHost) {
        const uploadToEndpoint = async (endpoint: string) =>
          fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': mimeType,
            },
            body: blob,
          });

        let res = await uploadToEndpoint('/api/upload');
        let responseType = res.headers.get('content-type') || '';

        if (!responseType.includes('application/json')) {
          res = await uploadToEndpoint('/upload.php');
          responseType = res.headers.get('content-type') || '';
        }

        if (responseType.includes('application/json')) {
          const data = (await res.json()) as { url?: string; error?: string };
          if (!res.ok || !data.url) {
            throw new Error(data.error || 'ছবি আপলোড সম্পন্ন হয়নি।');
          }
          uploadedUrl = data.url;
        }
      }

      // On Vercel/static hosts (or when Node/PHP upload isn't available), try Firebase Storage first with quick fallback to compressed Firestore media
      if (!uploadedUrl) {
        try {
          const ext =
            mimeType === 'image/png'
              ? 'png'
              : mimeType === 'image/webp'
              ? 'webp'
              : mimeType === 'image/gif'
              ? 'gif'
              : 'jpg';
          const objectRef = storageRef(
            storage,
            `news-images/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
          );
          const storageUpload = (async () => {
            await uploadBytes(objectRef, blob, { contentType: mimeType });
            return getDownloadURL(objectRef);
          })();
          const timeoutReject = new Promise<string>((_, reject) => {
            window.setTimeout(
              () => reject(new Error('storage-unavailable')),
              3000
            );
          });
          uploadedUrl = await Promise.race([storageUpload, timeoutReject]);
        } catch {
          uploadedUrl = await uploadMediaToFirestore(file, user);
        }
      }

      setPreviewLoadError(false);
      setPreviewCandidateIndex(0);
      setForm((prev) => ({ ...prev, imageUrl: uploadedUrl }));
      setImageUploadFeedback({
        type: 'success',
        message: 'ছবিটি সফলভাবে আপলোড হয়েছে ও প্রিভিউয়ে যুক্ত হয়েছে।',
      });
    } catch (err) {
      setImageUploadFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি আপলোড করতে সমস্যা হয়েছে।',
      });
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const startEditing = (article: NewsArticle) => {
    setEditingId(article.id);
    setEditingReadCount(article.readCount || 1);
    setForm({
      category: article.category,
      tier: article.tier,
      headline: article.headline,
      deck: article.deck,
      author: article.author,
      authorRole: article.authorRole,
      dateline: article.dateline,
      imageUrl: article.imageUrl || '',
      imageCaption: article.imageCaption || '',
      pullQuote: article.pullQuote || '',
      bodyText: article.body.join('\n\n'),
      isBreaking: Boolean(article.isBreaking),
      status: article.status || 'published',
    });
    setFeedback(null);
    setImageUploadFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;

    setFeedback(null);

    if (imageUrlIssue) {
      setFeedback({ type: 'error', message: imageUrlIssue });
      setImageUploadFeedback({ type: 'error', message: imageUrlIssue });
      return;
    }

    if (form.imageUrl.trim() && previewLoadError) {
      const msg =
        'আপনার দেওয়া ছবির লিংকটি লোড হচ্ছে না। অনুগ্রহ করে সঠিক সরাসরি ছবির লিংক দিন অথবা ছবির ঘর খালি করে নিচের আর্কাইভ থেকে ছবি বেছে নিন।';
      setFeedback({ type: 'error', message: msg });
      setImageUploadFeedback({ type: 'error', message: msg });
      return;
    }

    const paragraphs = form.bodyText
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const payload: ArticleInput = {
      category: form.category,
      tier: form.tier,
      headline: form.headline,
      deck: form.deck,
      author: form.author,
      authorRole: form.authorRole,
      dateline: form.dateline,
      publishedAt: formatCurrentBengaliDateTime(),
      readTime: estimateReadTimeBengali(paragraphs),
      imageUrl: form.imageUrl,
      imageCaption: form.imageCaption,
      pullQuote: form.pullQuote,
      body: paragraphs,
      isBreaking: form.isBreaking,
      status: form.status,
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await updateArticle(editingId, payload, editingReadCount);
        setFeedback({
          type: 'success',
          message: 'সংবাদটি সফলভাবে হালনাগাদ করা হয়েছে।',
        });
      } else {
        await createArticle(payload, user);
        setFeedback({
          type: 'success',
          message: 'নতুন সংবাদ সফলভাবে প্রকাশিত ও সংরক্ষিত হয়েছে।',
        });
      }
      resetForm();
      await loadAdminList();
      await onArticlesChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'সংবাদ প্রকাশ করতে ত্রুটি হয়েছে।',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    try {
      await deleteArticle(id);
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      setFeedback({
        type: 'success',
        message: 'সংবাদটি মুছে ফেলা হয়েছে।',
      });
      await loadAdminList();
      await onArticlesChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'সংবাদ মুছতে সমস্যা হয়েছে।',
      });
    }
  };

  const handleSeedStarter = async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    setFeedback(null);
    try {
      const added = await seedStarterArticlesToFirestore(user);
      setFeedback({
        type: 'success',
        message:
          added > 0
            ? `${added}টি প্রাথমিক সংবাদ ডাটাবেসে যুক্ত হয়েছে।`
            : 'প্রাথমিক সংবাদগুলো ইতিমধ্যেই ডাটাবেসে রয়েছে।',
      });
      await loadAdminList();
      await onArticlesChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'ডাটাবেসে সংবাদ যুক্ত করতে সমস্যা হয়েছে।',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleDownloadZip = async (type: 'cpanel' | 'source') => {
    if (!user || !isAdmin) return;
    setDownloadingZipType(type);
    setZipFeedback(null);
    if (readyZipDownload?.url) {
      URL.revokeObjectURL(readyZipDownload.url);
      setReadyZipDownload(null);
    }

    const fallbackFilename =
      type === 'cpanel'
        ? 'gonokotha-cpanel-public_html.zip'
        : 'gonokotha-full-project.zip';

    try {
      const idToken = await user.getIdToken();
      const res = await fetch(`/api/export-zip?type=${type}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/zip')) {
        if (contentType.includes('application/json')) {
          const errData = (await res.json()) as { error?: string };
          throw new Error(errData.error || 'ZIP ফাইল ডাউনলোড করা যায়নি।');
        }
        throw new Error(
          'এই স্ট্যাটিক হোস্টিংয়ে সার্ভার ZIP এক্সপোর্ট সক্রিয় নেই। AI Studio প্রিভিউ সার্ভার থেকে ডাউনলোড করুন।'
        );
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = /filename="?([^";\n]+)"?/i.exec(disposition);
      const filename = match?.[1] || fallbackFilename;

      const objectUrl = URL.createObjectURL(blob);
      setReadyZipDownload({ url: objectUrl, filename });

      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setZipFeedback({
        type: 'success',
        message: `${filename} তৈরি হয়েছে। ডাউনলোড শুরু না হলে নিচের লিংকে ট্যাপ করুন।`,
      });
    } catch (err) {
      setZipFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'ZIP ফাইল ডাউনলোড করতে সমস্যা হয়েছে।',
      });
    } finally {
      setDownloadingZipType(null);
    }
  };

  return (
    <section className="py-8 pb-20">
      <div className="border-b border-[#F1D2D2] dark:border-[#422024] pb-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#1A1111] dark:text-[#FAF0F0] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>প্রচ্ছদে ফিরে যান</span>
          </button>
          <span className="text-[#E5BABA] dark:text-[#4B2328]" aria-hidden="true">
            |
          </span>
          <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#1A1111] dark:text-[#FAF0F0]">
            গনকথা.কম — এডমিন নিউজরুম
          </h1>
        </div>

        {user && (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-[#5E4B4B] dark:text-[#C7A9A9]">
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#E5BABA] dark:border-[#4B2328] rounded-sm hover:bg-[#FDF2F2] dark:hover:bg-[#291518] text-[#1A1111] dark:text-[#FAF0F0] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট</span>
            </button>
          </div>
        )}
      </div>

      {!authReady ? (
        <div className="py-16 text-center text-sm text-[#5E4B4B] dark:text-[#C7A9A9]">
          যাচাই করা হচ্ছে...
        </div>
      ) : !user ? (
        <div className="max-w-lg mx-auto my-8 p-8 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm text-center space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[#1A1111] dark:text-[#FAF0F0]">
            এডমিন লগইন
          </h2>
          <p className="text-sm leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
            সংবাদ প্রকাশ, ফেসবুক ফটোকার্ড তৈরি এবং cPanel-এর জন্য প্রোজেক্টের ZIP ফাইল ডাউনলোড করতে অনুমোদিত এডমিন Google অ্যাকাউন্ট ({PRIMARY_ADMIN_EMAIL}) দিয়ে লগইন করুন।
          </p>
          {feedback && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">
              {feedback.message}
            </p>
          )}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold rounded-sm transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Google দিয়ে এডমিন লগইন</span>
          </button>
        </div>
      ) : !isAdmin ? (
        <div className="max-w-lg mx-auto my-8 p-8 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm text-center space-y-4">
          <h2 className="font-serif text-xl font-bold text-[#B91C1C] dark:text-[#F87171]">
            অনুমোদন প্রয়োজন
          </h2>
          <p className="text-sm leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
            আপনি বর্তমানে <strong>{user.email}</strong> হিসেবে লগইন আছেন, তবে এই অ্যাকাউন্টে এডমিন পোস্ট করার অনুমতি নেই। অনুগ্রহ করে <strong>{PRIMARY_ADMIN_EMAIL}</strong> অ্যাকাউন্ট দিয়ে লগইন করুন।
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-5 py-2 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold rounded-sm cursor-pointer transition-colors"
          >
            অন্য অ্যাকাউন্ট দিয়ে লগইন করুন
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Admin Workspace Segmented Switcher */}
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#FCE8E8] dark:bg-[#291518] border border-[#F1D2D2] dark:border-[#422024] rounded-sm"
            role="tablist"
            aria-label="এডমিন কাজের ধাপ"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'publish'}
              onClick={() => setActiveTab('publish')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'publish'
                  ? 'bg-[#B91C1C] text-white shadow-xs'
                  : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
              }`}
            >
              সংবাদ প্রকাশ ও তালিকা
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'photocard'}
              onClick={() => {
                if (form.headline.trim()) {
                  const catLabel =
                    CATEGORIES.find((c) => c.id === form.category)?.label ||
                    'বাংলাদেশ';
                  setPhotocardDraft({
                    headline: form.headline,
                    deck: form.deck,
                    categoryLabel: catLabel,
                    publishedAt: formatCurrentBengaliDateTime(),
                    imageUrl: form.imageUrl || undefined,
                    author: form.author,
                  });
                }
                setActiveTab('photocard');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'photocard'
                  ? 'bg-[#B91C1C] text-white shadow-xs'
                  : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>ফেসবুক ফটোকার্ড তৈরি</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cpanel'}
              onClick={() => setActiveTab('cpanel')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'cpanel'
                  ? 'bg-[#B91C1C] text-white shadow-xs'
                  : 'text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#1A1111] dark:hover:text-[#FAF0F0]'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>হোস্টিং ও Vercel / cPanel</span>
            </button>
          </div>

          {activeTab === 'photocard' ? (
            <PhotocardStudio
              initialDraft={photocardDraft}
              articles={photocardArticles}
            />
          ) : activeTab === 'cpanel' ? (
            <div className="max-w-4xl space-y-6">
              <div className="p-6 sm:p-8 bg-white dark:bg-[#1A0F11] border border-[#F1D2D2] dark:border-[#422024] rounded-sm space-y-6">
                <div className="pb-4 border-b border-[#F1D2D2] dark:border-[#422024]">
                  <h2 className="font-serif text-xl font-bold text-[#1A1111] dark:text-[#FAF0F0]">
                    Vercel ও cPanel হোস্টিং ডিপ্লয় এবং ব্যাকআপ (.zip)
                  </h2>
                  <p className="mt-1.5 text-sm text-[#5E4B4B] dark:text-[#C7A9A9] leading-relaxed">
                    GitHub-এর মাধ্যমে সরাসরি Vercel-এ লাইভ করুন অথবা এক ক্লিকে সম্পূর্ণ প্রজেক্ট/বিল্ড ZIP ডাউনলোড করুন।
                  </p>
                </div>

                {zipFeedback && (
                  <div
                    className={`p-3.5 rounded-sm border text-xs flex flex-wrap items-center justify-between gap-3 ${
                      zipFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-[#991B1B] dark:text-[#F87171]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span className="break-words [overflow-wrap:anywhere]">
                        {zipFeedback.message}
                      </span>
                    </div>
                    {readyZipDownload && (
                      <a
                        href={readyZipDownload.url}
                        download={readyZipDownload.filename}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-sm whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>ফাইল সেভ করুন ({readyZipDownload.filename})</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="p-5 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#F87171]">
                        cPanel · সরাসরি public_html-এর জন্য
                      </span>
                      <h3 className="font-serif text-lg font-bold text-[#1A1111] dark:text-[#FAF0F0]">
                        cPanel রেডি বিল্ড ফাইল (.zip)
                      </h3>
                      <p className="text-xs leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
                        এতে বিল্ড করা সম্পূর্ণ সাইট (<code className="text-[#1A1111] dark:text-[#FAF0F0]">index.html</code>, <code className="text-[#1A1111] dark:text-[#FAF0F0]">.htaccess</code>, সব ছবি ও ডিজাইন) তৈরি অবস্থায় আছে। cPanel-এ সরাসরি <code className="text-[#1A1111] dark:text-[#FAF0F0]">public_html</code>-এ Extract করলেই লাইভ হবে।
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingZipType !== null}
                      onClick={() => handleDownloadZip('cpanel')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {downloadingZipType === 'cpanel'
                          ? 'ZIP তৈরি ও ডাউনলোড হচ্ছে...'
                          : 'cPanel রেডি বিল্ড ডাউনলোড (.zip)'}
                      </span>
                    </button>
                  </div>

                  <div className="p-5 bg-[#FCE8E8] dark:bg-[#291518] border border-[#F1D2D2] dark:border-[#422024] rounded-sm flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#F87171]">
                        Vercel / GitHub ও পূর্ণ ব্যাকআপ
                      </span>
                      <h3 className="font-serif text-lg font-bold text-[#1A1111] dark:text-[#FAF0F0]">
                        সম্পূর্ণ প্রজেক্ট সোর্স কোড (.zip)
                      </h3>
                      <p className="text-xs leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
                        এতে <code className="text-[#1A1111] dark:text-[#FAF0F0]">vercel.json</code>, <code className="text-[#1A1111] dark:text-[#FAF0F0]">src</code>, <code className="text-[#1A1111] dark:text-[#FAF0F0]">package.json</code> ও Firebase কনফিগ রয়েছে। GitHub-এ আপলোড করে Vercel-এ Import করলে স্বয়ংক্রিয়ভাবে লাইভ হবে।
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingZipType !== null}
                      onClick={() => handleDownloadZip('source')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#991B1B] hover:bg-[#7F1D1D] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold rounded-sm transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {downloadingZipType === 'source'
                          ? 'ZIP তৈরি ও ডাউনলোড হচ্ছে...'
                          : 'সম্পূর্ণ সোর্স কোড ডাউনলোড (.zip)'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F1D2D2] dark:border-[#422024] grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-[#5E4B4B] dark:text-[#C7A9A9] leading-relaxed">
                  <div className="space-y-2">
                    <p className="font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                      Vercel-এ লাইভ করার সহজ ৩ ধাপ:
                    </p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>
                        উপরের <strong>সম্পূর্ণ সোর্স কোড (.zip)</strong> ডাউনলোড করে GitHub রিপোজিটরিতে আপলোড করুন (অথবা AI Studio থেকে সরাসরি GitHub-এ পুশ করুন)।
                      </li>
                      <li>
                        <strong>vercel.com</strong>-এ লগইন করে <strong>Add New → Project</strong> থেকে রিপোজিটরিটি Import করে <strong>Deploy</strong> চাপুন (<code className="text-[#1A1111] dark:text-[#FAF0F0]">vercel.json</code> ইতিমধ্যেই প্রস্তুত আছে)।
                      </li>
                      <li>
                        লাইভ লিংক (যেমন <code className="text-[#1A1111] dark:text-[#FAF0F0]">your-site.vercel.app</code>) পাওয়ার পর <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>-এ গিয়ে ডোমেইনটি যোগ করুন।
                      </li>
                    </ol>
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                      cPanel-এ আপলোড করার সহজ ৩ ধাপ:
                    </p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>
                        <strong>cPanel রেডি বিল্ড (.zip)</strong> ফাইলটি ডাউনলোড করুন।
                      </li>
                      <li>
                        cPanel → <strong>File Manager → public_html</strong>-এ গিয়ে ZIP ফাইলটি Upload ও <strong>Extract</strong> করুন।
                      </li>
                      <li>
                        Firebase Console → Authentication → Settings → Authorized domains-এ আপনার ডোমেইন (যেমন <code className="text-[#1A1111] dark:text-[#FAF0F0]">gonokotha.com</code>) যোগ করুন।
                      </li>
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left 7 Cols: Publish / Edit Form */}
          <div className="lg:col-span-7">
            <div className="p-6 sm:p-8 bg-white dark:bg-[#1A0F11] border border-[#F1D2D2] dark:border-[#422024] rounded-sm">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#F1D2D2] dark:border-[#422024]">
                <h2 className="font-serif text-xl font-bold text-[#1A1111] dark:text-[#FAF0F0]">
                  {editingId ? 'সংবাদ সম্পাদনা করুন' : 'নতুন সংবাদ পোস্ট করুন'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                  >
                    + নতুন পোস্ট লিখুন
                  </button>
                )}
              </div>

              {feedback && (
                <div
                  className={`mb-5 p-3.5 rounded-sm border text-xs flex items-start gap-2 overflow-hidden ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-[#991B1B] dark:text-[#F87171]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {feedback.message}
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="post-category"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      বিভাগ
                    </label>
                    <select
                      id="post-category"
                      value={form.category}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          category: e.target.value as Exclude<CategoryId, 'all'>,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    >
                      {POSTABLE_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="post-tier"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      প্রদর্শনের স্থান
                    </label>
                    <select
                      id="post-tier"
                      value={form.tier}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          tier: e.target.value as NewsArticle['tier'],
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    >
                      <option value="standard">সাধারণ বিভাগীয় সংবাদ</option>
                      <option value="featured">শীর্ষ প্রতিবেদন (৩ কলাম)</option>
                      <option value="lead">প্রধান সংবাদ (হিরো লিড)</option>
                      <option value="opinion">সম্পাদকীয় ও মতামত</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="post-headline"
                    className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                  >
                    শিরোনাম *
                  </label>
                  <input
                    id="post-headline"
                    type="text"
                    required
                    maxLength={300}
                    value={form.headline}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, headline: e.target.value }))
                    }
                    placeholder="সংবাদের মূল শিরোনাম লিখুন..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="post-deck"
                    className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                  >
                    সংক্ষিপ্ত সারসংক্ষেপ (ডেক) *
                  </label>
                  <textarea
                    id="post-deck"
                    required
                    rows={2}
                    maxLength={600}
                    value={form.deck}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, deck: e.target.value }))
                    }
                    placeholder="শিরোনামের নিচে দেখানোর জন্য ১-২ লাইনের সারসংক্ষেপ..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="post-author"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      প্রতিবেদক / লেখক
                    </label>
                    <input
                      id="post-author"
                      type="text"
                      required
                      maxLength={120}
                      value={form.author}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, author: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="post-role"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      পদবি / ডেস্ক
                    </label>
                    <input
                      id="post-role"
                      type="text"
                      required
                      maxLength={120}
                      value={form.authorRole}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          authorRole: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="post-dateline"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      প্রতিবেদন স্থান
                    </label>
                    <input
                      id="post-dateline"
                      type="text"
                      required
                      maxLength={80}
                      value={form.dateline}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          dateline: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                    সংবাদের ছবি (ডিভাইস থেকে আপলোড অথবা লিংক)
                  </span>

                  {/* Upload from Device Box */}
                  <div className="p-4 bg-[#FDF2F2] dark:bg-[#1F1113] border border-dashed border-[#E5BABA] dark:border-[#4B2328] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-sm bg-[#FCE8E8] dark:bg-[#291518] flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5 text-[#B91C1C] dark:text-[#F87171]" />
                      </div>
                      <div className="text-xs">
                        <p className="font-semibold text-[#1A1111] dark:text-[#FAF0F0]">
                          আপনার কম্পিউটার বা মোবাইল থেকে ছবি বাছাই করুন
                        </p>
                        <p className="text-[#5E4B4B] dark:text-[#C7A9A9]">
                          JPG, PNG, WebP বা GIF ফরম্যাট (স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হবে)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        ref={fileInputRef}
                        id="post-image-file"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleImageFileChange}
                        className="sr-only"
                      />
                      <label
                        htmlFor="post-image-file"
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                          uploadingImage
                            ? 'bg-[#5E4B4B] text-white opacity-75 pointer-events-none'
                            : 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingImage ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড করুন'}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Inline Upload Feedback Right Below Upload Box (Visible on Mobile) */}
                  {imageUploadFeedback && (
                    <div
                      className={`p-3.5 rounded-sm border text-xs space-y-2 ${
                        imageUploadFeedback.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-[#991B1B] dark:text-[#FCA5A5]'
                      }`}
                    >
                      <p className="leading-relaxed break-words [overflow-wrap:anywhere]">
                        {imageUploadFeedback.message}
                      </p>
                      {imageUploadFeedback.showHostingHelper && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <a
                            href="https://imgbb.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold rounded-sm transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>ImgBB-তে ছবি আপলোড করে লিংক আনুন</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Live Uploaded / Selected Image Preview */}
                  {form.imageUrl && (
                    <div className="space-y-2">
                      <div className="relative w-full max-w-sm border border-[#F1D2D2] dark:border-[#422024] rounded-sm overflow-hidden bg-[#FDF2F2] dark:bg-[#1F1113]">
                        {isMediaReference(form.imageUrl) && !resolvedPreviewSrc ? (
                          <div className="w-full h-44 flex items-center justify-center text-xs text-[#5E4B4B] dark:text-[#C7A9A9]">
                            ছবি লোড হচ্ছে...
                          </div>
                        ) : (
                          <img
                            src={
                              previewCandidates[previewCandidateIndex] ||
                              normalizeNewsImageUrl(resolvedPreviewSrc) ||
                              resolvedPreviewSrc ||
                              form.imageUrl
                            }
                            alt="নির্বাচিত সংবাদের ছবি"
                            referrerPolicy="no-referrer"
                            onLoad={() => setPreviewLoadError(false)}
                          onError={() => {
                            if (
                              previewCandidateIndex + 1 <
                              previewCandidates.length
                            ) {
                              setPreviewCandidateIndex((prev) => prev + 1);
                            } else {
                              setPreviewLoadError(true);
                            }
                          }}
                            className="w-full h-44 object-cover block"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, imageUrl: '' }))
                          }
                          aria-label="ছবি সরান"
                          className="absolute top-2 right-2 p-1.5 bg-[#7F1D1D]/85 hover:bg-[#7F1D1D] text-white rounded-sm cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {(imageUrlIssue || previewLoadError) && (
                        <p className="text-xs text-[#B91C1C] dark:text-[#F87171] leading-relaxed">
                          {imageUrlIssue ||
                            'সতর্কতা: এই লিংকটি ছবি হিসেবে লোড হচ্ছে না (হয়তো Google Drive-এ "Anyone with the link" চালু নেই অথবা সরাসরি ছবির লিংক নয়)। প্রকাশ করলে সংবাদের ছবি দেখা যাবে না—অনুগ্রহ করে সরাসরি ছবির লিংক (.jpg/.png/.webp) দিন।'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Optional External URL Input + Presets */}
                  <div>
                    <label
                      htmlFor="post-image"
                      className="block text-[11px] font-medium text-[#5E4B4B] dark:text-[#C7A9A9] mb-1"
                    >
                      সরাসরি ছবির লিংক (ImgBB Direct link / Google Drive পাবলিক লিংক) দিন অথবা নিচের আর্কাইভ থেকে বেছে নিন
                    </label>
                    <input
                      id="post-image"
                      type="text"
                      maxLength={1000}
                      value={form.imageUrl}
                      onChange={(e) => {
                        setImageUploadFeedback(null);
                        setForm((prev) => ({ ...prev, imageUrl: e.target.value }));
                      }}
                      onBlur={(e) => {
                        const normalized = normalizeNewsImageUrl(e.target.value);
                        if (normalized && normalized !== e.target.value) {
                          setForm((prev) => ({ ...prev, imageUrl: normalized }));
                        }
                      }}
                      placeholder="https://i.ibb.co/... অথবা https://drive.google.com/..."
                      className="w-full px-3.5 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, imageUrl: preset.url }))
                        }
                        className="px-2.5 py-1 text-[11px] bg-[#FCE8E8] dark:bg-[#291518] hover:bg-[#F5CECE] dark:hover:bg-[#3A1E22] text-[#7F1D1D] dark:text-[#FCA5A5] rounded-xs cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="post-caption"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      ছবির ক্যাপশন (ঐচ্ছিক)
                    </label>
                    <input
                      id="post-caption"
                      type="text"
                      maxLength={300}
                      value={form.imageCaption}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          imageCaption: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="post-quote"
                      className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                    >
                      মূল উদ্ধৃতি (ঐচ্ছিক)
                    </label>
                    <input
                      id="post-quote"
                      type="text"
                      maxLength={500}
                      value={form.pullQuote}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          pullQuote: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="post-body"
                    className="block text-xs font-semibold text-[#1A1111] dark:text-[#FAF0F0] mb-1.5"
                  >
                    বিস্তারিত সংবাদ * (প্রতিটি অনুচ্ছেদের মাঝে নতুন লাইন দিন)
                  </label>
                  <textarea
                    id="post-body"
                    required
                    rows={7}
                    value={form.bodyText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, bodyText: e.target.value }))
                    }
                    placeholder="এখানে বিস্তারিত সংবাদ লিখুন..."
                    className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#F1D2D2] dark:border-[#422024]">
                  <div className="flex flex-wrap items-center gap-5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1A1111] dark:text-[#FAF0F0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isBreaking}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            isBreaking: e.target.checked,
                          }))
                        }
                        className="accent-[#B91C1C]"
                      />
                      <span>শিরোনাম স্লাইডারে দেখান</span>
                    </label>

                    <select
                      aria-label="প্রকাশের অবস্থা"
                      value={form.status}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          status: e.target.value as 'published' | 'draft',
                        }))
                      }
                      className="px-2.5 py-1.5 text-xs bg-[#FFFDFD] dark:bg-[#140C0D] border border-[#E5BABA] dark:border-[#4B2328] rounded-sm text-[#1A1111] dark:text-[#FAF0F0]"
                    >
                      <option value="published">সরাসরি প্রকাশ (Published)</option>
                      <option value="draft">খসড়া (Draft)</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const catLabel =
                          CATEGORIES.find((c) => c.id === form.category)
                            ?.label || 'বাংলাদেশ';
                        setPhotocardDraft({
                          headline: form.headline,
                          deck: form.deck,
                          categoryLabel: catLabel,
                          publishedAt: formatCurrentBengaliDateTime(),
                          imageUrl: form.imageUrl || undefined,
                          author: form.author,
                        });
                        setActiveTab('photocard');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#B91C1C] dark:border-[#F87171] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-semibold rounded-sm hover:bg-[#FDF2F2] dark:hover:bg-[#291518] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>ফটোকার্ড বানান</span>
                    </button>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {submitting
                          ? 'সংরক্ষণ হচ্ছে...'
                          : editingId
                          ? 'সংবাদ হালনাগাদ করুন'
                          : 'সংবাদ প্রকাশ করুন'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>

          {/* Right 5 Cols: Firestore Published & Draft Posts Manager */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm">
              <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E5BABA] dark:border-[#4B2328]">
                <h2 className="font-serif text-lg font-bold text-[#1A1111] dark:text-[#FAF0F0]">
                  ডাটাবেস সংবাদ তালিকা ({adminArticles.length})
                </h2>
                {adminArticles.length === 0 && !loadingList && (
                  <button
                    type="button"
                    onClick={handleSeedStarter}
                    disabled={seeding}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-medium rounded-sm cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>
                      {seeding ? 'যুক্ত হচ্ছে...' : 'প্রাথমিক সংবাদ যুক্ত করুন'}
                    </span>
                  </button>
                )}
              </div>

              {loadingList ? (
                <p className="py-8 text-center text-xs text-[#5E4B4B] dark:text-[#C7A9A9]">
                  সংবাদ লোড হচ্ছে...
                </p>
              ) : adminArticles.length === 0 ? (
                <p className="py-6 text-xs leading-relaxed text-[#5E4B4B] dark:text-[#C7A9A9]">
                  ডাটাবেসে এখনো নতুন কোনো পোস্ট নেই। বাম পাশের ফর্ম ব্যবহার করে আপনার প্রথম সংবাদ প্রকাশ করুন অথবা উপরের বোতাম দিয়ে প্রাথমিক সংবাদগুলো ডাটাবেসে যুক্ত করুন।
                </p>
              ) : (
                <div className="divide-y divide-[#E5BABA] dark:divide-[#4B2328]">
                  {adminArticles.map((item) => (
                    <div key={item.id} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#5E4B4B] dark:text-[#C7A9A9]">
                        <span>
                          {item.categoryLabel} ·{' '}
                          {item.status === 'draft' ? 'খসড়া' : 'প্রকাশিত'}
                        </span>
                        <span>{item.publishedAt}</span>
                      </div>
                      <h3 className="font-serif text-sm font-bold text-[#1A1111] dark:text-[#FAF0F0] leading-snug">
                        {item.headline}
                      </h3>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => startEditing(item)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1A1111] dark:text-[#FAF0F0] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>সম্পাদনা</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPhotocardDraft({
                              headline: item.headline,
                              deck: item.deck,
                              categoryLabel: item.categoryLabel,
                              publishedAt: item.publishedAt,
                              imageUrl: item.imageUrl,
                              author: item.author,
                            });
                            setActiveTab('photocard');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>ফটোকার্ড</span>
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                            >
                              নিশ্চিত মুছুন
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#5E4B4B] dark:text-[#C7A9A9] hover:underline cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#5E4B4B] dark:text-[#C7A9A9] hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>মুছুন</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
          )}
        </div>
      )}
    </section>
  );
};
