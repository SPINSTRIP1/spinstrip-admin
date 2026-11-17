"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { usePathname } from "next/navigation";

/** Light / dark / system theme (class on <html>, saved by next-themes). The sign-in screen stays light. */
const LIGHT_ONLY_PREFIXES = ["/login"];

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const lightOnly = LIGHT_ONLY_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      forcedTheme={lightOnly ? "light" : undefined}
    >
      {children}
    </NextThemesProvider>
  );
}
