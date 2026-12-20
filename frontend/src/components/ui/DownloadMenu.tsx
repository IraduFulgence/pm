"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReportFile } from "@/lib/reportFile";
import { useUI } from "@/store/useUI";
import { Button } from ".";

// The libraries that write the files are large, so they load with the first download
const FORMATS = [
  { label: "PDF", hint: "To read, print or send", icon: FileText, save: async (file: ReportFile) => (await import("@/lib/downloadPdf")).downloadPdf(file) },
  { label: "Excel", hint: "To sort, filter and calculate", icon: FileSpreadsheet, save: async (file: ReportFile) => (await import("@/lib/downloadExcel")).downloadExcel(file) },
];

/** Offers what is on screen as a PDF or an Excel file. `file` is called when a format is picked. */
export function DownloadMenu({ file }: { file: () => ReportFile }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const notify = useUI((s) => s.notify);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const save = async (format: (typeof FORMATS)[number]) => {
    setOpen(false);
    setBusy(true);
    try {
      await format.save(file());
    } catch (error) {
      console.error(error);
      notify(`The ${format.label} file couldn't be created. Check your connection and try again.`);
    }
    setBusy(false);
  };

  return (
    <div ref={root} className="relative">
      <Button variant="primary" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Download size={16} /> {busy ? "Preparing…" : "Download"} <ChevronDown size={14} />
      </Button>
      {open && (
        <div className="absolute left-0 z-20 mt-1 w-60 rounded-xl border border-line bg-surface p-1 shadow-lg sm:right-0 sm:left-auto">
          {FORMATS.map((f) => (
            <button key={f.label} onClick={() => void save(f)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-2 focus-visible:bg-surface-2">
              <f.icon size={18} className="shrink-0 text-muted" />
              <span>
                <span className="block text-sm font-medium">{f.label}</span>
                <span className="block text-xs text-muted">{f.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
