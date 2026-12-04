"use client";

import { useEffect } from "react";

export function TabVisibilityWatcher() {
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.tabHidden = document.hidden
        ? "true"
        : "false";
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      delete document.documentElement.dataset.tabHidden;
    };
  }, []);

  return null;
}

export function GradientBlob({
  variant = "hero",
}: {
  variant?: "hero" | "subtle";
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="eco-blob-drift absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full will-change-transform sm:h-[520px] sm:w-[520px]"
        style={{
          background:
            variant === "hero"
              ? "radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, rgba(20, 83, 45, 0.08) 45%, transparent 72%)"
              : "radial-gradient(circle, rgba(20, 83, 45, 0.10) 0%, transparent 70%)",
        }}
      />
      <div
        className="eco-blob-drift absolute -left-28 top-1/3 h-[360px] w-[360px] rounded-full will-change-transform sm:h-[460px] sm:w-[460px]"
        style={{
          animationDelay: "-6s",
          background:
            "radial-gradient(circle, rgba(180, 83, 9, 0.10) 0%, rgba(16, 185, 129, 0.05) 48%, transparent 72%)",
        }}
      />
    </div>
  );
}
