"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Loader from "@/components/loader";
import { useAuth } from "@/hooks/use-auth";
import { isAdminAccount, tokenExpiry } from "@/lib/admin-access";

/** Keeps admin pages behind sign-in: no session, a non-admin account or an expired token goes to /login. */
export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, accessToken, refreshToken, isAuthenticated, logout } = useAuth();
  const allowed = isAuthenticated && isAdminAccount(user, accessToken);

  useEffect(() => {
    if (!allowed) {
      if (isAuthenticated) logout();
      router.replace(`/login${pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : ""}`);
      return;
    }
    // Without a refresh token, sign out when the token runs out rather than failing every request.
    const expiresAt = tokenExpiry(accessToken);
    if (!expiresAt || refreshToken) return;
    const timer = window.setTimeout(() => {
      logout();
      router.replace("/login");
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [allowed, isAuthenticated, accessToken, refreshToken, logout, router, pathname]);

  if (!allowed) return <Loader />;
  return <>{children}</>;
}
