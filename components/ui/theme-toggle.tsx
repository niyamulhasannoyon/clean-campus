"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useTheme } from "@/components/theme/theme-provider";
import { triggerHaptic } from "@/lib/native";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={() => {
        void triggerHaptic("light");
        toggleTheme();
      }}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border border-ledger-border bg-ledger-surface text-ledger-secondary transition-[transform,background-color,color,border-color] duration-150 hover:border-ledger-forest/35 hover:bg-ledger-recessed hover:text-ledger-ink active:scale-[0.96] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus ${className}`}
    >
      {isDark ? (
        <Sun size={18} aria-hidden="true" className="text-amber-400" />
      ) : (
        <Moon size={18} aria-hidden="true" />
      )}
    </button>
  );
}
