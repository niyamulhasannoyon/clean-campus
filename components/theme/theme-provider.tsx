"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { syncNativeStatusBar, syncNativeTheme } from "@/lib/native";

export type AppTheme = "light" | "dark";

const THEME_STORAGE_KEY = "cleancampus_theme";

interface ThemeContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyDocumentTheme(next: AppTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (next === "dark") {
    root.dataset.theme = "dark";
  } else {
    delete root.dataset.theme;
  }

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute("content", next);
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      "content",
      next === "dark" ? "#0E1210" : "#F6F4EE",
    );
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>("light");

  useEffect(() => {
    let initial: AppTheme = "light";
    try {
      if (window.localStorage.getItem(THEME_STORAGE_KEY) === "dark") {
        initial = "dark";
      }
    } catch {
      initial = "light";
    }
    setThemeState(initial);
    applyDocumentTheme(initial);
    void syncNativeTheme(initial);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next: AppTheme = event.newValue === "dark" ? "dark" : "light";
      setThemeState(next);
      applyDocumentTheme(next);
      void syncNativeTheme(next);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    applyDocumentTheme(theme);
    void syncNativeStatusBar(theme);
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    try {
      if (next === "dark") {
        window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
      } else {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    applyDocumentTheme(next);
    void syncNativeTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
