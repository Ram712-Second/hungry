import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BRAND } from "@/lib/constants";
import { hexToHslTriplet, readableForeground } from "@/lib/helpers";

type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  brandColor: string;
  setBrandColor: (hex: string) => void;
}

const THEME_KEY = "rl.theme.v2";
const BRAND_KEY = "rl.brand.v2";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function initialMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY) as ThemeMode | null;
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* ignore */
  }
  return "light";
}

/**
 * One provider for the whole app: it owns the business brand colour (a single
 * CSS variable, so branding changes in one place) and light/dark mode.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [brandColor, setBrandColorState] = useState<string>(
    () => localStorage.getItem(BRAND_KEY) ?? BRAND.primary,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", mode === "dark");
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--brand", hexToHslTriplet(brandColor));
    root.style.setProperty("--brand-foreground", readableForeground(brandColor));
    try {
      localStorage.setItem(BRAND_KEY, brandColor);
    } catch {
      /* ignore */
    }
  }, [brandColor]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      setMode: setModeState,
      toggleMode: () => setModeState((prev) => (prev === "dark" ? "light" : "dark")),
      brandColor,
      setBrandColor: setBrandColorState,
    }),
    [mode, brandColor],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside <ThemeProvider>");
  return context;
}
