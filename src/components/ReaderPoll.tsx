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
      className="p-4 bg-[#F8FAFC] dark:bg-[#1B1A17] border border-[#E5E7EB] dark:border-[#2C2A25]"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#E5E7EB] dark:border-[#3A3730]">
        <h3
          id="poll-heading"
          className="font-serif text-base font-bold text-[#121212] dark:text-[#F2F0EB]"
        >
          জনমত জরিপ
        </h3>
        <span className="text-xs text-[#6B7280] dark:text-[#A8A29E] tabular-nums">
          মোট: {toBengaliDigits(totalVotes)}
        </span>
      </div>

      <p className="text-sm font-medium leading-relaxed text-[#121212] dark:text-[#F2F0EB] mb-4">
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
                        ? 'font-semibold text-[#D90429] dark:text-[#FCA5A5]'
                        : 'text-[#121212] dark:text-[#E7E4DC]'
                    }
                  >
                    {opt.label}
                    {isChosen ? ' (আপনার মত)' : ''}
                  </span>
                  <span className="font-semibold text-[#121212] dark:text-[#F2F0EB] tabular-nums shrink-0">
                    {toBengaliDigits(pct)}%
                  </span>
                </div>
                <div className="w-full h-2 bg-[#E5E7EB] dark:bg-[#2C2A25] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isChosen
                        ? 'bg-[#D90429] dark:bg-[#DC2626]'
                        : 'bg-[#6B7280] dark:bg-[#57534E]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <form onSubmit={handleVote} className="space-y-2">
          {poll.options.map((opt) => (
            <label
              key={opt.id}
              className="flex items-center gap-2.5 p-2 hover:bg-white dark:hover:bg-[#262420] cursor-pointer text-sm text-[#121212] dark:text-[#E7E4DC]"
            >
              <input
                type="radio"
                name={`poll-${poll.id}`}
                value={opt.id}
                checked={draftChoice === opt.id}
                onChange={() => setDraftChoice(opt.id)}
                className="accent-[#D90429] dark:accent-[#F2F0EB]"
              />
              <span>{opt.label}</span>
            </label>
          ))}
          <button
            type="submit"
            className="w-full mt-2 py-2 px-4 bg-[#121212] hover:bg-[#D90429] dark:bg-[#F2F0EB] dark:text-[#121212] dark:hover:bg-[#D90429] dark:hover:text-white text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            মতামত দিন
          </button>
        </form>
      )}
    </section>
  );
};
