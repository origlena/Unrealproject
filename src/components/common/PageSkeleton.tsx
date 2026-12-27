import React from 'react';

interface PageSkeletonProps {
  variant?: 'default' | 'grid' | 'detail' | 'checkout' | 'account' | 'admin';
}

const BrandedLoaderPill: React.FC = () => (
  <div className="flex items-center justify-center pb-5">
    <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#F7FAF6] border border-[#E1EAE1]">
      <img
        src="/brand/logo-mark.png"
        alt="CraftoLearn"
        className="w-5 h-5 object-contain animate-pulse motion-reduce:animate-none"
        decoding="async"
      />
      <span className="text-[11px] font-semibold text-[#5B6B60] tracking-tight">
        Loading CraftoLearn...
      </span>
    </div>
  </div>
);

export const PageSkeleton: React.FC<PageSkeletonProps> = ({ variant = 'default' }) => {
  if (variant === 'grid') {
    return (
      <div className="bg-white min-h-[70vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <BrandedLoaderPill />
          <div className="space-y-2 pb-4 border-b border-[#E1EAE1]">
            <div className="h-7 w-56 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-80 max-w-full rounded-md skeleton-shimmer" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="bg-white border border-[#E1EAE1] rounded-2xl overflow-hidden"
              >
                <div className="aspect-[4/3] skeleton-shimmer" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-3.5 w-4/5 rounded skeleton-shimmer" />
                  <div className="h-2.5 w-3/5 rounded skeleton-shimmer" />
                  <div className="h-9 w-full rounded-xl skeleton-shimmer mt-2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="bg-white min-h-[70vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <BrandedLoaderPill />
          <div className="h-4 w-28 rounded skeleton-shimmer" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 aspect-[4/3] rounded-2xl border border-[#E1EAE1] skeleton-shimmer" />
            <div className="lg:col-span-5 bg-white border border-[#E1EAE1] rounded-2xl p-6 space-y-4">
              <div className="h-4 w-24 rounded skeleton-shimmer" />
              <div className="h-7 w-4/5 rounded-lg skeleton-shimmer" />
              <div className="h-10 w-36 rounded-lg skeleton-shimmer" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 rounded-xl skeleton-shimmer" />
                ))}
              </div>
              <div className="h-11 w-full rounded-xl skeleton-shimmer" />
              <div className="h-11 w-full rounded-xl skeleton-shimmer" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'checkout') {
    return (
      <div className="bg-white min-h-[75vh]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <BrandedLoaderPill />
          <div className="space-y-2 pb-4 border-b border-[#E1EAE1]">
            <div className="h-4 w-24 rounded skeleton-shimmer" />
            <div className="h-8 w-44 rounded-lg skeleton-shimmer" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="h-64 bg-white border border-[#E1EAE1] rounded-2xl p-6 space-y-3">
                <div className="h-5 w-40 rounded skeleton-shimmer" />
                <div className="h-10 w-full rounded-xl skeleton-shimmer" />
                <div className="h-10 w-full rounded-xl skeleton-shimmer" />
                <div className="h-10 w-2/3 rounded-xl skeleton-shimmer" />
              </div>
              <div className="h-44 bg-white border border-[#E1EAE1] rounded-2xl p-6 space-y-3">
                <div className="h-5 w-36 rounded skeleton-shimmer" />
                <div className="h-12 w-full rounded-xl skeleton-shimmer" />
                <div className="h-12 w-full rounded-xl skeleton-shimmer" />
              </div>
            </div>
            <div className="lg:col-span-5 h-72 bg-white border border-[#E1EAE1] rounded-2xl p-6 space-y-4">
              <div className="h-5 w-36 rounded skeleton-shimmer" />
              <div className="h-4 w-full rounded skeleton-shimmer" />
              <div className="h-4 w-3/4 rounded skeleton-shimmer" />
              <div className="h-12 w-full rounded-xl skeleton-shimmer mt-4" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'account' || variant === 'admin') {
    return (
      <div className="bg-white min-h-[75vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
          <BrandedLoaderPill />
          <div className="h-24 bg-white border border-[#E1EAE1] rounded-2xl p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full skeleton-shimmer shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-48 rounded skeleton-shimmer" />
              <div className="h-3.5 w-64 max-w-full rounded skeleton-shimmer" />
            </div>
          </div>
          <div className="flex gap-2 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 w-28 rounded-full skeleton-shimmer shrink-0" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-40 bg-white border border-[#E1EAE1] rounded-2xl skeleton-shimmer" />
            <div className="h-40 bg-white border border-[#E1EAE1] rounded-2xl skeleton-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-[65vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
        <div className="flex flex-col items-center justify-center gap-3 pb-4">
          <img
            src="/brand/logo-mark.png"
            alt="CraftoLearn"
            className="w-10 h-10 object-contain animate-pulse motion-reduce:animate-none"
            decoding="async"
          />
          <span className="text-xs font-semibold text-[#5B6B60]">Loading CraftoLearn...</span>
        </div>
        <div className="h-7 w-56 rounded-lg skeleton-shimmer" />
        <div className="h-4 w-96 max-w-full rounded skeleton-shimmer" />
        <div className="h-52 bg-white border border-[#E1EAE1] rounded-2xl skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-32 bg-white border border-[#E1EAE1] rounded-2xl skeleton-shimmer" />
          <div className="h-32 bg-white border border-[#E1EAE1] rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
};
