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

const AMBIENT_NODES = [
  { top: "14%", left: "8%", size: 7, delay: "0s", duration: "11s", tone: "teal" },
  { top: "24%", right: "11%", size: 9, delay: "-2.8s", duration: "13s", tone: "emerald" },
  { top: "52%", left: "5%", size: 6, delay: "-5.2s", duration: "14s", tone: "ochre" },
  { top: "38%", right: "6%", size: 7, delay: "-1.6s", duration: "12s", tone: "teal" },
  { top: "68%", right: "14%", size: 8, delay: "-4.1s", duration: "15s", tone: "emerald" },
] as const;

export function GradientBlob({
  variant = "hero",
}: {
  variant?: "hero" | "subtle";
}) {
  const isHero = variant === "hero";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Masked architectural campus grid */}
      <div
        className="eco-hero-grid absolute inset-x-0 top-0 h-[760px]"
        style={{
          opacity: isHero ? 0.95 : 0.55,
          maskImage:
            "radial-gradient(ellipse 86% 74% at 54% 26%, #000 32%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 86% 74% at 54% 26%, #000 32%, transparent 100%)",
        }}
      />

      {/* Primary top-right teal-emerald aurora orb */}
      <div
        className="eco-blob-drift absolute -right-24 -top-28 h-[460px] w-[460px] rounded-full will-change-transform sm:h-[580px] sm:w-[580px]"
        style={{
          background: isHero
            ? "radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(13, 86, 91, 0.12) 44%, transparent 72%)"
            : "radial-gradient(circle, rgba(16, 185, 129, 0.14) 0%, rgba(13, 86, 91, 0.06) 48%, transparent 72%)",
        }}
      />

      {/* Secondary warm ochre-sage counter-drifting orb */}
      <div
        className="eco-blob-drift-alt absolute -left-32 top-[28%] h-[380px] w-[380px] rounded-full will-change-transform sm:h-[500px] sm:w-[500px]"
        style={{
          animationDelay: "-5s",
          background: isHero
            ? "radial-gradient(circle, rgba(180, 83, 9, 0.14) 0%, rgba(16, 185, 129, 0.07) 48%, transparent 72%)"
            : "radial-gradient(circle, rgba(180, 83, 9, 0.09) 0%, transparent 70%)",
        }}
      />

      {isHero ? (
        <>
          {/* Soft breathing spotlight behind the hero dispatch showcase */}
          <div
            className="eco-aura-pulse absolute right-[8%] top-[120px] hidden h-[420px] w-[420px] rounded-full will-change-transform lg:block"
            style={{
              background:
                "radial-gradient(circle, rgba(13, 86, 91, 0.13) 0%, rgba(16, 185, 129, 0.08) 46%, transparent 72%)",
            }}
          />

          {/* Faint rotating campus telemetry arcs */}
          <svg
            viewBox="0 0 600 600"
            fill="none"
            className="eco-orbit-slow absolute -right-40 top-6 hidden h-[560px] w-[560px] opacity-45 will-change-transform md:block"
          >
            <circle
              cx="300"
              cy="300"
              r="260"
              stroke="var(--border-hairline)"
              strokeWidth="1"
              strokeDasharray="6 10"
            />
            <circle
              cx="300"
              cy="300"
              r="195"
              stroke="var(--glass-border)"
              strokeWidth="1"
              strokeDasharray="3 9"
            />
            <circle cx="300" cy="40" r="4" fill="var(--accent-emerald)" fillOpacity="0.45" />
            <circle cx="495" cy="300" r="3" fill="var(--teal-link)" fillOpacity="0.4" />
          </svg>

          {/* Subtle floating signal nodes */}
          {AMBIENT_NODES.map((node, index) => {
            const color =
              node.tone === "emerald"
                ? "rgba(16, 185, 129, 0.34)"
                : node.tone === "ochre"
                  ? "rgba(180, 83, 9, 0.28)"
                  : "rgba(13, 86, 91, 0.32)";

            return (
              <span
                key={index}
                className="eco-particle-float absolute hidden rounded-full will-change-transform md:block"
                style={{
                  top: node.top,
                  left: "left" in node ? node.left : undefined,
                  right: "right" in node ? node.right : undefined,
                  width: node.size,
                  height: node.size,
                  backgroundColor: color,
                  boxShadow: `0 0 12px ${color}`,
                  animationDelay: node.delay,
                  animationDuration: node.duration,
                }}
              />
            );
          })}
        </>
      ) : null}
    </div>
  );
}
