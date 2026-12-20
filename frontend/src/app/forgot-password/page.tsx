"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthCard, FormError } from "@/components/layout/AuthCard";
import { Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPassword />
    </Suspense>
  );
}

function ForgotPassword() {
  // Filled in from the sign-in page
  const [email, setEmail] = useState(useSearchParams().get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSentTo(email.trim());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  if (sentTo)
    return (
      <AuthCard title="Check your email">
        <p className="text-sm">
          If <span className="font-medium">{sentTo}</span> has an account, we&apos;ve sent it a link to choose a new password. The link works for 60 minutes.
        </p>
        <p className="mt-3 text-sm text-muted">Nothing there after a few minutes? Look in your spam folder, or ask your administrator to send you new login details.</p>
        <Link href="/login" className="mt-6 inline-block text-sm font-medium text-accent">
          Back to sign in
        </Link>
      </AuthCard>
    );

  return (
    <AuthCard title="Forgot your password?" intro="Enter the email you sign in with and we'll send you a link to choose a new one.">
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Email">
          <Input type="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="h-11" />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" disabled={busy} className="h-11 w-full">
          {busy ? "Sending…" : "Send reset link"}
        </Button>
        <Link href="/login" className="justify-self-center text-sm text-muted hover:text-fg">
          Back to sign in
        </Link>
      </form>
    </AuthCard>
  );
}
