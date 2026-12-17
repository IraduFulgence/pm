"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button, Modal } from "@/components/ui";

/** Shows a new temporary password. The server keeps only a hash, so this is the one chance to copy it. */
export function TemporaryPassword({ name, email, password, onClose }: { name: string; email: string; password: string; onClose: () => void }) {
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
      <p className="text-sm">
        {name} can sign in as <span className="font-medium">{email}</span> with this password, and change it in Settings.
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-sm break-all select-all">{password}</code>
        <Button size="sm" onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted">Copy it now: it won&apos;t be shown again.</p>
    </Modal>
  );
}
