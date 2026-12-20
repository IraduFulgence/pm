"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button, Modal } from "@/components/ui";

export interface Login {
  name: string;
  email: string;
  password: string;
  /** Whether the login details were emailed; null when nobody asked for that */
  emailed?: boolean | null;
}

/** Shows a new temporary password. The server keeps only a hash, so this is the one chance to copy it. */
export function TemporaryPassword({ name, email, password, emailed, onClose }: Login & { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      // No clipboard access; the password can still be selected by hand
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Temporary password"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {emailed != null && (
        <p role="status" className={`mb-3 rounded-lg px-3 py-2 text-sm ${emailed ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}>
          {emailed ? `We emailed these login details to ${email}.` : "The email couldn't be sent, so pass these login details on yourself."}
        </p>
      )}
      <p className="text-sm">
        {name} can sign in as <span className="font-medium">{email}</span> with this password, and change it in Settings.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-sm break-all select-all">{password}</code>
        <Button size="sm" onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted">{emailed ? "It won't be shown here again." : "Copy it now: it won't be shown again."}</p>
    </Modal>
  );
}
