import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db } from '../firebase';
import { CATEGORIES, NEWS_ARTICLES } from '../data/newsData';
import { CategoryId, NewsArticle } from '../types/news';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import { normalizeNewsImageUrl } from '../utils/imageUrl';
import { formatBengaliDateTime } from '../utils/bengaliDate';

export const PRIMARY_ADMIN_EMAIL = 'bdraselsikder@gmail.com';
export const AUTHORIZED_ADMIN_EMAILS = [
  'bdraselsikder@gmail.com',
  'posttangail@gmail.com',
];

export interface ArticleInput {
  category: Exclude<CategoryId, 'all'>;
  tier: 'lead' | 'featured' | 'standard' | 'opinion';
  headline: string;
  deck: string;
  author: string;
  authorRole: string;
  dateline: string;
  publishedAt?: string;
  readTime: string;
  imageUrl?: string;
  imageCaption?: string;
  pullQuote?: string;
  body: string[];
  isBreaking: boolean;
  status: 'published' | 'draft';
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || `news-${Date.now()}`;
}

export function formatCurrentBengaliDateTime(): string {
  return formatBengaliDateTime();
}

export function estimateReadTimeBengali(paragraphs: string[]): string {
  const words = paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(2, Math.ceil(words / 160));
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const bnMins = String(mins)
    .split('')
    .map((c) => (c >= '0' && c <= '9' ? digits[Number(c)] : c))
    .join('');
  return `${bnMins} মিনিট পাঠ`;
}

function docToArticle(id: string, data: Record<string, unknown>): NewsArticle {
  const createdAt = data.createdAt as Timestamp | undefined;
  return {
    id,
    slug: String(data.slug || id),
    category: (data.category as Exclude<CategoryId, 'all'>) || 'bangladesh',
    categoryLabel: String(data.categoryLabel || 'বাংলাদেশ'),
    tier: (data.tier as NewsArticle['tier']) || 'standard',
    headline: String(data.headline || ''),
    deck: String(data.deck || ''),
    author: String(data.author || 'রাসেল সিকদার'),
    authorRole: String(data.authorRole || 'নিজস্ব প্রতিবেদক'),
    dateline: String(data.dateline || 'ঢাকা'),
    publishedAt: String(data.publishedAt || 'আজকের সংস্করণ'),
    readTime: String(data.readTime || '৩ মিনিট পাঠ'),
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : undefined,
    imageCaption:
      typeof data.imageCaption === 'string' && data.imageCaption
        ? data.imageCaption
        : undefined,
    pullQuote:
      typeof data.pullQuote === 'string' && data.pullQuote
        ? data.pullQuote
        : undefined,
    body: Array.isArray(data.body)
      ? data.body.map((p) => String(p))
      : [''],
    isBreaking: Boolean(data.isBreaking),
    status: data.status === 'draft' ? 'draft' : 'published',
    readCount: typeof data.readCount === 'number' ? data.readCount : 0,
    authorUid: typeof data.authorUid === 'string' ? data.authorUid : undefined,
    createdAtMs: createdAt ? createdAt.toMillis() : 0,
    fromFirestore: true,
  };
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (
    user.email &&
    AUTHORIZED_ADMIN_EMAILS.includes(user.email.toLowerCase())
  ) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    // Non-admins will receive permission-denied on other admin docs; return false safely
    return false;
  }
}

export async function fetchPublishedArticles(): Promise<NewsArticle[]> {
  const path = 'articles';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) =>
      docToArticle(d.id, d.data() as Record<string, unknown>)
    );
    return items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllArticlesForAdmin(): Promise<NewsArticle[]> {
  const path = 'articles';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) =>
      docToArticle(d.id, d.data() as Record<string, unknown>)
    );
    return items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function buildValidatedArticlePayload(input: ArticleInput) {
  const catMeta = CATEGORIES.find((c) => c.id === input.category);
  const categoryLabel = catMeta ? catMeta.label : 'বাংলাদেশ';

  const headline = input.headline.trim().slice(0, 300);
  const deck = input.deck.trim().slice(0, 600);
  const author = (input.author.trim() || 'রাসেল সিকদার').slice(0, 120);
  const authorRole = (input.authorRole.trim() || 'সম্পাদক, গনকথা.কম').slice(0, 120);
  const dateline = (input.dateline.trim() || 'ঢাকা').slice(0, 80);
  const body = input.body
    .map((p) => p.trim().slice(0, 4000))
    .filter((p) => p.length >= 5)
    .slice(0, 40);

  if (headline.length < 5) {
    throw new Error('শিরোনাম কমপক্ষে ৫ অক্ষরের হতে হবে।');
  }
  if (deck.length < 5) {
    throw new Error('সংক্ষিপ্ত বিবরণ কমপক্ষে ৫ অক্ষরের হতে হবে।');
  }
  if (body.length === 0) {
    throw new Error('মূল সংবাদে কমপক্ষে একটি অনুচ্ছেদ (৫+ অক্ষর) লিখতে হবে।');
  }

  const publishedAt = (
    input.publishedAt?.trim() || formatCurrentBengaliDateTime()
  ).slice(0, 80);
  const readTime = (
    input.readTime.trim() || estimateReadTimeBengali(body)
  ).slice(0, 40);

  const payload: Record<string, unknown> = {
    category: input.category,
    categoryLabel,
    tier: input.tier,
    headline,
    deck,
    author,
    authorRole,
    dateline,
    publishedAt,
    readTime,
    body,
    isBreaking: Boolean(input.isBreaking),
    status: input.status,
  };

  const trimmedImg = normalizeNewsImageUrl(input.imageUrl);
  if (trimmedImg) {
    if (trimmedImg.length > 1000) {
      throw new Error('ছবির লিংক (URL) ১০০০ অক্ষরের বেশি হতে পারবে না।');
    }
    if (
      !trimmedImg.startsWith('/') &&
      !trimmedImg.startsWith('https://') &&
      !trimmedImg.startsWith('http://') &&
      !trimmedImg.startsWith('media://')
    ) {
      throw new Error(
        'ছবির লিংক অবশ্যই https://, http:// অথবা আপলোড করা ছবির পাথ হতে হবে।'
      );
    }
    payload.imageUrl = trimmedImg;
  }

  const trimmedCaption = input.imageCaption?.trim();
  if (trimmedCaption) {
    payload.imageCaption = trimmedCaption.slice(0, 300);
  }

  const trimmedQuote = input.pullQuote?.trim();
  if (trimmedQuote) {
    payload.pullQuote = trimmedQuote.slice(0, 500);
  }

  return payload;
}

export async function createArticle(
  input: ArticleInput,
  user: User
): Promise<string> {
  const id = sanitizeId(`post-${Date.now()}`);
  const slug = VALID_ID_REGEX.test(id) ? id : `post-${Date.now()}`;
  const path = `articles/${id}`;

  const validated = buildValidatedArticlePayload(input);
  const payload = {
    ...validated,
    slug,
    readCount: 1,
    authorUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'articles', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateArticle(
  id: string,
  input: ArticleInput,
  existingReadCount = 1
): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `articles/${safeId}`;
  const validated = buildValidatedArticlePayload(input);

  const payload = {
    ...validated,
    slug: safeId,
    readCount: Math.max(0, Math.floor(existingReadCount)),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'articles', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteArticle(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `articles/${safeId}`;
  try {
    await deleteDoc(doc(db, 'articles', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterArticlesToFirestore(user: User): Promise<number> {
  const starterBatch = NEWS_ARTICLES.slice(0, 8);
  let count = 0;

  for (const item of starterBatch) {
    const safeId = sanitizeId(item.id);
    const ref = doc(db, 'articles', safeId);
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) continue;

      const payload: Record<string, unknown> = {
        slug: safeId,
        category: item.category,
        categoryLabel: item.categoryLabel,
        tier: item.tier,
        headline: item.headline.slice(0, 300),
        deck: item.deck.slice(0, 600),
        author: item.author.slice(0, 120),
        authorRole: item.authorRole.slice(0, 120),
        dateline: item.dateline.slice(0, 80),
        publishedAt: item.publishedAt.slice(0, 80),
        readTime: item.readTime.slice(0, 40),
        body: item.body.slice(0, 40),
        isBreaking: Boolean(item.isBreaking),
        status: 'published',
        readCount: item.readCount,
        authorUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (item.imageUrl) payload.imageUrl = item.imageUrl;
      if (item.imageCaption) payload.imageCaption = item.imageCaption;
      if (item.pullQuote) payload.pullQuote = item.pullQuote;

      await setDoc(ref, payload);
      count += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `articles/${safeId}`);
    }
  }

  return count;
}
