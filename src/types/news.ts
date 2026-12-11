export type CategoryId =
  | 'all'
  | 'bangladesh'
  | 'politics'
  | 'international'
  | 'economy'
  | 'tech'
  | 'sports'
  | 'culture'
  | 'opinion';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
}

export interface NewsArticle {
  id: string;
  slug: string;
  category: Exclude<CategoryId, 'all'>;
  categoryLabel: string;
  tier: 'lead' | 'featured' | 'standard' | 'opinion';
  headline: string;
  deck: string;
  author: string;
  authorRole: string;
  dateline: string;
  publishedAt: string;
  readTime: string;
  imageUrl?: string;
  imageCaption?: string;
  pullQuote?: string;
  body: string[];
  isBreaking?: boolean;
  status?: 'published' | 'draft';
  readCount: number;
  authorUid?: string;
  createdAtMs?: number;
  fromFirestore?: boolean;
}

export interface PollData {
  id: string;
  question: string;
  options: {
    id: string;
    label: string;
    votes: number;
  }[];
}
