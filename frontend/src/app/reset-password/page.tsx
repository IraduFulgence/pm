"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthCard, FormError } from "@/components/layout/AuthCard";
import { Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/api";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}

function ResetPassword() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) return setError("The two passwords are different.");
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  if (!token)
    return (
      <AuthCard title="This link is incomplete">
        <p className="text-sm">Open the link from the email again, or ask for a new one.</p>
        <Link href="/forgot-password" className="mt-6 inline-block text-sm font-medium text-accent">
          Send a new link
        </Link>
      </AuthCard>
    );

  if (done)
    return (
      <AuthCard title="Your password was changed">
        <p className="text-sm">Sign in with your new password. Anywhere else you were signed in, you&apos;ll need to sign in again.</p>
        <Link href="/login" className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent text-sm font-medium text-accent-fg">
          Sign in
        </Link>
      </AuthCard>
    );

  return (
    <AuthCard title="Choose a new password" intro="At least 8 characters.">
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="New password">
          <Input type="password" autoComplete="new-password" autoFocus required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
        </Field>
        <Field label="New password again">
          <Input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={again} onChange={(e) => setAgain(e.target.value)} className="h-11" />
        </Field>
        {error && (
          <FormError>
            {error}{" "}
            {/expired|used/.test(error) && (
              <Link href="/forgot-password" className="font-medium underline">
                Send a new link
              </Link>
            )}
          </FormError>
        )}
        <Button type="submit" variant="primary" disabled={busy} className="h-11 w-full">
          {busy ? "Saving…" : "Save password"}
        </Button>
      </form>
    </AuthCard>
  );
}
