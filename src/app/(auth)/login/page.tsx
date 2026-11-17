"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isLoading } = useAuth();
  const [form, setForm] = useState({ emailOrUsername: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.emailOrUsername.trim() || !form.password) {
      setError("Enter your email and password.");
      return;
    }
    const res = await login({ emailOrUsername: form.emailOrUsername.trim(), password: form.password });
    if (!res.success) {
      setError(res.error);
      return;
    }
    toast.success("Welcome back");
    const next = searchParams.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  };

  return (
    <form onSubmit={submit} className="w-full max-w-[420px] rounded-3xl border bg-card p-8 shadow-xl shadow-black/5">
      <div className="flex items-center gap-2">
        <Image src="/logo.svg" alt="SpinStrip" width={110} height={34} className="h-[34px] w-[110px]" priority />
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" /> Admin
        </span>
      </div>
      <h1 className="mt-10 font-display text-xl font-bold text-foreground">Sign in to the admin console</h1>
      <p className="mt-1 text-sm text-muted-foreground">Only SpinStrip admin accounts can sign in.</p>

      <div className="mt-7 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email or username</Label>
          <Input
            id="email"
            autoComplete="username"
            value={form.emailOrUsername}
            onChange={(e) => setForm((prev) => ({ ...prev, emailOrUsername: e.target.value }))}
            placeholder="you@spinstrip.com"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              placeholder="Your password"
              className="pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" variant="brand" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="animate-spin" /> Signing in…
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-background p-4"
      style={{ backgroundImage: "url('/background.png')", backgroundRepeat: "no-repeat", backgroundSize: "40%" }}
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
