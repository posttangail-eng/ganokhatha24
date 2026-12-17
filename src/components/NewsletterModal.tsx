import React, { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { GonokothaLogo } from './GonokothaLogo';

interface NewsletterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewsletterModal: React.FC<NewsletterModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [email, setEmail] = useState('');
  const [edition, setEdition] = useState<'daily' | 'weekly'>('daily');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setEmail('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="newsletter-modal-title"
    >
      <div
        className="w-full max-w-md bg-[#FAF8F3] dark:bg-[#1A1917] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm p-6 sm:p-8 shadow-xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleResetAndClose}
          aria-label="বন্ধ করুন"
          className="absolute top-4 right-4 p-2 text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <GonokothaLogo size="sm" className="mb-4" />

        {submitted ? (
          <div className="py-4 space-y-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#14532D] dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2
                  id="newsletter-modal-title"
                  className="font-serif text-xl font-bold text-[#111110] dark:text-[#F2F0EB] mb-1"
                >
                  সদস্যতা নিশ্চিত হয়েছে
                </h2>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                  ধন্যবাদ! আপনার <span className="font-medium text-[#111110] dark:text-[#F2F0EB]">{email}</span> ঠিকানায় গনকথা.কম-এর {edition === 'daily' ? 'দৈনিক সকালের সংস্করণ' : 'সাপ্তাহিক বিশ্লেষণ সংকলন'} পাঠানো হবে।
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-full py-2.5 px-4 bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
            >
              সংবাদপত্রে ফিরে যান
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h2
                id="newsletter-modal-title"
                className="font-serif text-2xl font-bold text-[#111110] dark:text-[#F2F0EB] mb-1.5"
              >
                গনকথা প্রাত্যহিক নিউজলেটার
              </h2>
              <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                প্রতিদিন সকালে দিনের সবচেয়ে গুরুত্বপূর্ণ সংবাদ, বিশ্লেষণ ও সম্পাদকীয় সরাসরি আপনার ইনবক্সে পান।
              </p>
            </div>

            <div className="flex gap-2 p-1 bg-[#E7E3D8] dark:bg-[#262420] rounded-sm">
              <button
                type="button"
                onClick={() => setEdition('daily')}
                className={`flex-1 py-2 px-3 text-xs font-medium rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                  edition === 'daily'
                    ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
                }`}
              >
                দৈনিক সংস্করণ
              </button>
              <button
                type="button"
                onClick={() => setEdition('weekly')}
                className={`flex-1 py-2 px-3 text-xs font-medium rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                  edition === 'weekly'
                    ? 'bg-[#111110] text-white dark:bg-[#F2F0EB] dark:text-[#111110] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#111110] dark:hover:text-[#F2F0EB]'
                }`}
              >
                সাপ্তাহিক বিশ্লেষণ
              </button>
            </div>

            <div>
              <label
                htmlFor="newsletter-email"
                className="block text-xs font-medium text-[#111110] dark:text-[#F2F0EB] mb-1.5"
              >
                আপনার ইমেইল ঠিকানা
              </label>
              <input
                id="newsletter-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#121211] border border-[#C9C3B5] dark:border-[#3A3730] rounded-sm text-[#111110] dark:text-[#F2F0EB] focus:outline-none focus:border-[#111110] dark:focus:border-[#F2F0EB]"
              />
              {error && (
                <p className="mt-1.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-[#111110] hover:bg-[#991B1B] dark:bg-[#F2F0EB] dark:text-[#111110] dark:hover:bg-[#991B1B] dark:hover:text-white text-white text-sm font-semibold rounded-sm transition-colors cursor-pointer"
            >
              সদস্যতা নিশ্চিত করুন
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
