import React from 'react';

export function ListSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-3 py-2" aria-label="Carregando conteúdo">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="border border-slate-200/80 rounded-xl p-4 bg-white space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1">
              <div className="skeleton-box w-3 h-3 rounded-full shrink-0" />
              <div className="skeleton-box h-3.5 w-40 sm:w-56" />
              <div className="skeleton-box h-3 w-20 hidden sm:block" />
            </div>
            <div className="skeleton-box h-5 w-16 rounded-full" />
          </div>
          <div className="skeleton-box h-3 w-11/12" />
          <div className="skeleton-box h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function ArticlesSkeleton() {
  return (
    <div className="space-y-4 py-1" aria-label="Carregando artigos">
      <div className="border border-slate-200/80 rounded-xl p-4 bg-slate-50/70 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="skeleton-box h-4 w-32 rounded-full" />
          <div className="skeleton-box h-3 w-16" />
        </div>
        <div className="skeleton-box h-4 w-full" />
        <div className="skeleton-box h-4 w-4/5" />
        <div className="skeleton-box h-3 w-full" />
        <div className="skeleton-box h-3 w-5/6" />
        <div className="pt-1 flex items-center justify-between">
          <div className="skeleton-box h-6 w-28 rounded-full" />
          <div className="skeleton-box h-3 w-16" />
        </div>
      </div>

      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-1.5 border-b border-slate-100 pb-2.5">
            <div className="flex justify-between">
              <div className="skeleton-box h-2.5 w-20" />
              <div className="skeleton-box h-2.5 w-14" />
            </div>
            <div className="skeleton-box h-3.5 w-11/12" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReaderSkeleton({ label = 'Carregando teor completo...' }) {
  return (
    <div className="space-y-4 py-2" aria-label={label}>
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <div className="space-y-2.5">
        <div className="skeleton-box h-3.5 w-full" />
        <div className="skeleton-box h-3.5 w-11/12" />
        <div className="skeleton-box h-3.5 w-5/6" />
      </div>
      <div className="pt-2 space-y-2.5">
        <div className="skeleton-box h-4 w-2/5" />
        <div className="skeleton-box h-3.5 w-full" />
        <div className="skeleton-box h-3.5 w-10/12" />
        <div className="skeleton-box h-3.5 w-full" />
        <div className="skeleton-box h-3.5 w-3/4" />
      </div>
      <div className="pt-2 space-y-2.5">
        <div className="skeleton-box h-3.5 w-full" />
        <div className="skeleton-box h-3.5 w-9/12" />
      </div>
    </div>
  );
}
