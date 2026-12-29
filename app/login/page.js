"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandLockup } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, toApiError } from "@/lib/api-client";
import { safeNextPath } from "@/lib/navigation";
import { fieldErrors, loginSchema } from "@/lib/validation/schemas";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  const sessionNotice =
    searchParams.get("reason") === "session"
      ? "Sesi Anda tidak lagi memiliki akses aplikasi. Silakan masuk kembali."
      : null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (inFlight.current) return;

    const parsed = loginSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }

    setErrors({});
    setFailure(null);
    setPending(true);
    inFlight.current = true;
    try {
      await api.post("/auth/login", parsed.data);
      router.replace(safeNextPath(searchParams.get("next") ?? "/dashboard"));
    } catch (error) {
      const apiError = toApiError(error);
      setFailure(apiError.message);
      if (apiError.fields) setErrors(apiError.fields);
      setPending(false);
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      {(failure || sessionNotice) && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger-surface p-3 text-sm text-destructive">
          <WorkspaceIcon name="alert" className="mt-0.5 size-4 shrink-0" />
          <span>{failure ?? sessionNotice}</span>
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="login-email">Email</Label>
        <div className="relative">
          <WorkspaceIcon name="mail" className="pointer-events-none absolute inset-y-0 left-3.5 my-auto size-4 text-muted-foreground" />
          <Input
            className="h-12 rounded-xl pl-10"
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {errors.email && (
          <p id="login-email-error" className="text-sm text-destructive">
            {errors.email[0]}
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="login-password">Kata sandi</Label>
        <div className="relative">
          <WorkspaceIcon name="lock" className="pointer-events-none absolute inset-y-0 left-3.5 my-auto size-4 text-muted-foreground" />
          <Input
            className="h-12 rounded-xl pr-12 pl-10"
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "login-password-error" : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            aria-controls="login-password"
            aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute inset-y-0.5 right-0.5 grid size-11 place-items-center rounded-[0.625rem] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:-outline-offset-2"
          >
            <WorkspaceIcon name={showPassword ? "viewOff" : "view"} className="size-5" />
          </button>
        </div>
        {errors.password && (
          <p id="login-password-error" className="text-sm text-destructive">
            {errors.password[0]}
          </p>
        )}
      </div>

      <Button type="submit" size="lg" disabled={pending} className="relative mt-1 h-12 rounded-full px-12 font-semibold">
        {pending ? "Memproses…" : "Masuk"}
        <WorkspaceIcon name="arrowRight" className="absolute right-4 size-4" />
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="mx-auto grid min-h-svh max-w-[100rem] gap-6 p-5 sm:p-6 lg:grid-cols-[0.92fr_1fr]">
      <section className="grid min-w-0 grid-rows-[auto_1fr] lg:px-5 xl:px-9" aria-labelledby="login-title">
        <BrandLockup compact />
        <div className="grid place-items-center py-10 sm:py-14">
          <div className="w-full max-w-[27rem] rounded-[1.375rem] border bg-workspace-panel p-5 sm:p-8">
            <h1 id="login-title" className="mb-2 text-[1.75rem] leading-tight font-bold tracking-[-0.045em] sm:text-4xl">
              Masuk ke gudang
            </h1>
            <p className="mb-7 text-sm leading-relaxed text-muted-foreground">
              Gunakan akun yang diberikan oleh pengelola Firaza.
            </p>
            <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Memuat formulir…</p>}>
              <LoginForm />
            </Suspense>
          </div>
        </div>
      </section>
      <div className="login-visual hidden min-h-[32rem] items-end rounded-[1.375rem] border p-9 lg:flex xl:p-11">
        <p className="max-w-96 text-3xl leading-tight font-semibold tracking-[-0.035em] text-foreground xl:text-4xl">
          Persediaan hampers handuk pernikahan
        </p>
      </div>
    </main>
  );
}
