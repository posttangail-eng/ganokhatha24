import React, { useState } from 'react';
import { PollData } from '../types/news';

interface ReaderPollProps {
  poll: PollData;
}

const toBengaliDigits = (num: number): string => {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? digits[Number(ch)] : ch))
    .join('');
};

export const ReaderPoll: React.FC<ReaderPollProps> = ({ poll }) => {
  const storageKey = `gonokotha_poll_${poll.id}`;
  const [selectedOption, setSelectedOption] = useState<string | null>(() => {
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  });
  const [draftChoice, setDraftChoice] = useState<string>(poll.options[0].id);

  const hasVoted = selectedOption !== null;

  const computedOptions = poll.options.map((opt) => ({
    ...opt,
    votes: opt.id === selectedOption ? opt.votes + 1 : opt.votes,
  }));

  const totalVotes = computedOptions.reduce((sum, opt) => sum + opt.votes, 0);

  const handleVote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftChoice) return;
    setSelectedOption(draftChoice);
    try {
      localStorage.setItem(storageKey, draftChoice);
    } catch {
      // Ignore storage quota errors
    }
  };

  return (
    <section
      aria-labelledby="poll-heading"
      className="p-5 bg-[#FDF2F2] dark:bg-[#1F1113] border border-[#F1D2D2] dark:border-[#422024] rounded-sm"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#E5BABA] dark:border-[#4B2328]">
        <h3
          id="poll-heading"
          className="font-serif text-base font-bold text-[#1A1111] dark:text-[#FAF0F0]"
        >
          জনমত জরিপ
        </h3>
        <span className="text-xs text-[#5E4B4B] dark:text-[#C7A9A9] tabular-nums">
          মোট মতামত: {toBengaliDigits(totalVotes)}
        </span>
      </div>

      <p className="text-sm font-medium leading-relaxed text-[#1A1111] dark:text-[#FAF0F0] mb-4">
        {poll.question}
      </p>

      {hasVoted ? (
        <div className="space-y-3">
          {computedOptions.map((opt) => {
            const pct =
              totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
            const isChosen = opt.id === selectedOption;
            return (
              <div key={opt.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span
                    className={
                      isChosen
                        ? 'font-semibold text-[#991B1B] dark:text-[#FCA5A5]'
                        : 'text-[#1A1111] dark:text-[#F5E1E1]'
                    }
                  >
                    {opt.label}
                    {isChosen ? ' (আপনার মত)' : ''}
                  </span>
                  <span className="font-semibold text-[#1A1111] dark:text-[#FAF0F0] tabular-nums shrink-0">
                    {toBengaliDigits(pct)}%
                  </span>
                </div>
                <div className="w-full h-2 bg-[#F5D6D6] dark:bg-[#361B1E] rounded-xs overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isChosen
                        ? 'bg-[#B91C1C] dark:bg-[#EF4444]'
                        : 'bg-[#9CA3AF] dark:bg-[#6E494D]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <form onSubmit={handleVote} className="space-y-2.5">
          {poll.options.map((opt) => (
            <label
              key={opt.id}
              className="flex items-center gap-2.5 p-2 rounded-xs hover:bg-[#FCE6E6] dark:hover:bg-[#2C171A] cursor-pointer text-sm text-[#1A1111] dark:text-[#F5E1E1]"
            >
              <input
                type="radio"
                name={`poll-${poll.id}`}
                value={opt.id}
                checked={draftChoice === opt.id}
                onChange={() => setDraftChoice(opt.id)}
                className="accent-[#B91C1C]"
              />
              <span>{opt.label}</span>
            </label>
          ))}
          <button
            type="submit"
            className="w-full mt-2 py-2 px-4 bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-xs font-semibold rounded-sm transition-colors cursor-pointer"
          >
            মতামত দিন
          </button>
        </form>
      )}
    </section>
  );
};
