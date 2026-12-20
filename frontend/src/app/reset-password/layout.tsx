import type { Metadata } from "next";
import type { ReactNode } from "react";

// The address holds the reset token, so it isn't passed on to other sites
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default function ResetPasswordLayout({ children }: { children: ReactNode }) {
  return children;
}
