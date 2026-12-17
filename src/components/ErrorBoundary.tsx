import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0] text-[#111110] p-6">
          <div className="max-w-md w-full border border-[#DDD8CC] bg-[#FFFDF9] p-8 rounded-sm space-y-4 text-center">
            <h1 className="font-serif text-2xl font-bold text-[#111110]">
              গনকথা<span className="text-[#991B1B]">.কম</span>
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed">
              দুঃখিত, পৃষ্ঠাটি লোড করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#111110] hover:bg-[#991B1B] text-white text-xs font-semibold rounded-sm cursor-pointer transition-colors"
            >
              পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
