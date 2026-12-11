import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

export function LotusEmblem({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 4C15.5 9.5 14 14 14 18.5C14 22.2 15.8 25.2 18 27C20.2 25.2 22 22.2 22 18.5C22 14 20.5 9.5 18 4Z"
        stroke="currentColor"
        strokeWidth="1.6"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M14.2 21.5C10.4 18.8 7.5 14.8 6.5 10.5C10.5 11.4 13.8 14.3 15.2 18.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.8 21.5C25.6 18.8 28.5 14.8 29.5 10.5C25.5 11.4 22.2 14.3 20.8 18.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 24.5C11.5 27.5 14.8 29 18 29C21.2 29 24.5 27.5 27.5 24.5"
        stroke="#D4AF37"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="18" cy="31.5" r="1.4" fill="#D4AF37" />
    </svg>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F5F0FF] via-[#FDF2F8] to-[#FFF5EB] text-[#4C1D95] p-6 text-center ${className}`}
      >
        <LotusEmblem className="w-10 h-10 text-[#B45309] mb-2" />
        <span className="font-display text-sm font-semibold tracking-wide text-[#3B0764]">
          {fallbackTitle || alt}
        </span>
        <span className="text-xs text-[#6B4E8A] mt-1 flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> SAI SRI FANCY
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
