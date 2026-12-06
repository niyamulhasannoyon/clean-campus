"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { triggerHaptic } from "@/lib/native";

export function CopyChecksumButton({ checksum }: { checksum: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      void triggerHaptic("light");
      await navigator.clipboard.writeText(checksum);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-surface px-3.5 text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus sm:min-h-[38px] sm:w-auto"
    >
      {copied ? (
        <>
          <Check size={14} className="text-ledger-accentInk" aria-hidden="true" />
          <span>{t.download.checksumCopied}</span>
        </>
      ) : (
        <>
          <Copy size={14} aria-hidden="true" />
          <span>{t.download.copyChecksum}</span>
        </>
      )}
    </button>
  );
}
