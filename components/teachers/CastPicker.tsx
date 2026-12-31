"use client";

import Image from "next/image";
import { Check, Shirt } from "lucide-react";
import { useState } from "react";
import { CAST, castById, type CastId } from "@/lib/cast";
import { useChatStore } from "@/lib/chat/store";
import { cn } from "@/lib/utils";
import { Dialog } from "@/components/ui/Dialog";

/** The chosen 3D teacher; null until the saved settings are read. */
export const useCast = (): CastId | null => useChatStore((s) => (s.hydrated ? castById(s.settings.cast).id : null));

/** Cards to choose which 3D character teaches. */
export function CastPicker({ onPick }: { onPick?: () => void }) {
  const cast = useCast();
  const updateSettings = useChatStore((s) => s.updateSettings);
  return (
    <div role="group" aria-label="چهره معلم" className="cast-grid">
      {CAST.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={cast === c.id}
          className={cn("cast-card", cast === c.id && "cast-card-on")}
          onClick={() => {
            updateSettings({ cast: c.id });
            onPick?.();
          }}
        >
          <Image src={`/cast/${c.id}.webp`} alt="" width={240} height={240} unoptimized />
          <strong>{c.name}</strong>
          <span>{c.style}</span>
          {cast === c.id && <Check className="cast-check" aria-hidden />}
        </button>
      ))}
    </div>
  );
}

/** The button in a lesson that opens the cards. */
export function CastButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="cast-open" onClick={() => setOpen(true)} aria-label="تغییر چهره معلم">
        <Shirt className="size-4" /> <span>چهره معلم</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="چهره معلم را انتخاب کنید">
        <div className="p-4">
          <CastPicker onPick={() => setOpen(false)} />
        </div>
      </Dialog>
    </>
  );
}
