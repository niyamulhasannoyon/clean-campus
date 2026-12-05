"use client";

import { BellRing, Camera, CheckCircle2, UserCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";

export function HowItWorks() {
  const { lang } = useLanguage();
  const sectionRef = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);

  const steps =
    lang === "bn"
      ? [
          {
            number: "০১",
            title: "ছবি বা ভয়েস রিপোর্ট",
            description:
              "ময়লার ছবি তুলে বা বাংলা ভয়েসে ভবন, তলা ও জায়গার নাম উল্লেখ করে জমা দিন।",
            icon: Camera,
          },
          {
            number: "০২",
            title: "তাৎক্ষণিক জোন অ্যালার্ট",
            description:
              "নির্ধারিত ভবনের পরিচ্ছন্নতাকর্মী মামাদের ফোনে সাথে সাথে পুশ অ্যালার্ট যায়।",
            icon: BellRing,
          },
          {
            number: "০৩",
            title: "মামার কাজ গ্রহণ ও পরিষ্কার",
            description:
              "একজন কর্মী কাজটি গ্রহণ করেন (অন্যরা ডুপ্লিকেট কাজ নেয় না) এবং স্পট পরিষ্কার করেন।",
            icon: UserCheck,
          },
          {
            number: "০৪",
            title: "আফটার ফটো ও রেটিং",
            description:
              "পরিষ্কারের পরের ছবি আপলোড হলে রিপোর্টার রেটিং দেন বা প্রয়োজনে রি-ওপেন করেন।",
            icon: CheckCircle2,
          },
        ]
      : [
          {
            number: "01",
            title: "Snap or speak report",
            description:
              "Take a before-photo or record a voice note with the building, floor, and exact spot.",
            icon: Camera,
          },
          {
            number: "02",
            title: "Instant zone dispatch",
            description:
              "Approved cleaning staff assigned to that campus building receive an instant alert.",
            icon: BellRing,
          },
          {
            number: "03",
            title: "Staff accepts & cleans",
            description:
              "One staff member claims the task cleanly, preventing duplicates, and heads to the spot.",
            icon: UserCheck,
          },
          {
            number: "04",
            title: "After-photo verification",
            description:
              "Staff uploads an after-cleanup proof photo; the reporter can rate or reopen if needed.",
            icon: CheckCircle2,
          },
        ];

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDrawn(true);
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      setDrawn(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setDrawn(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sectionRef} className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-9 hidden h-0.5 overflow-hidden rounded-full bg-ledger-border lg:block"
      >
        <div
          style={{
            transform: drawn ? "scaleX(1)" : "scaleX(0)",
            transitionTimingFunction: "var(--ease-eco)",
          }}
          className="h-full w-full origin-left bg-hero-gradient transition-transform duration-1000"
        />
      </div>

      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li
              key={step.number}
              style={{
                transitionDelay: drawn ? `${index * 90}ms` : "0ms",
                transitionTimingFunction: "var(--ease-eco)",
              }}
              className={`relative rounded-2xl border border-ledger-border bg-ledger-surface p-5 shadow-ledger transition-[opacity,transform,border-color,box-shadow] duration-500 hover:border-ledger-forest/30 hover:shadow-soft ${
                drawn ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="relative z-10 flex h-11 w-11 items-center justify-center rounded-2xl border border-ledger-border bg-ledger-recessed text-ledger-accentInk">
                  <Icon size={20} aria-hidden="true" />
                </div>
                <span className="font-mono text-xs font-bold tracking-wider text-ledger-muted">
                  {step.number}
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold tracking-tight text-ledger-ink">
                {step.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
                {step.description}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
