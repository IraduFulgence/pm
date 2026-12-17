"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { useUI } from "@/store/useUI";

/** Short message that explains, for example, why a task couldn't be moved. */
export function Notice() {
  const { notice, notify } = useUI();
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(null), 7000);
    return () => clearTimeout(t);
  }, [notice, notify]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-60 flex justify-center px-4 lg:bottom-6">
      {notice && (
        <div className="animate-sheet pointer-events-auto flex max-w-md items-start gap-3 rounded-xl bg-fg px-4 py-3 text-sm text-bg shadow-xl">
          <p>{notice}</p>
          <button onClick={() => notify(null)} aria-label="Dismiss" className="mt-0.5 opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
