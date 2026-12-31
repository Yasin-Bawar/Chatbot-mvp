"use client";

import { BRAND } from "@/lib/brand";
import { useId } from "react";
import { cn } from "@/lib/utils";

/** «چراغ» brand mark: a lamp flame over an open book. */
export function LogoMark({ className }: { className?: string }) {
  // Unique gradient id: the same logo can be rendered in a hidden sidebar and the mobile bar.
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4F46E5" />
          <stop offset="0.6" stopColor="#7C6CF6" />
          <stop offset="1" stopColor="#60A5FA" />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <path d="M3 13.6c4.2-1.4 8.3-1 12 1.5v13.4c-3.7-2.4-7.8-2.8-12-1.3z" fill={`url(#${id})`} />
      <path d="M29 13.6c-4.2-1.4-8.3-1-12 1.5v13.4c3.7-2.4 7.8-2.8 12-1.3z" fill={`url(#${id})`} opacity="0.72" />
      <path d="M16 1.2c.5 3.2 4 4.7 4 8a4 4 0 0 1-8 0c0-1.7.9-2.8 1.7-3.8.2 1 .6 1.5 1.1 1.8-.2-2.2.2-4.3 1.2-6z" fill={`url(#${id}f)`} />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[22px] font-black tracking-tight text-[#1e1b4b]">{BRAND.name}</span>
    </div>
  );
}
