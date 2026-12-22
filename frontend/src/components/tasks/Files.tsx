"use client";

import { FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import type { Attachment, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

/** Same limits as the server, checked first so nobody waits for a refusal */
export const MAX_FILE_MB = 10;
export const MAX_FILES = 5;

export const fmtBytes = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

/** The files that can go, with the reason for any that can't on screen. */
export function acceptFiles(list: FileList | File[] | null, already = 0): File[] {
  const files = [...(list ?? [])];
  const notify = useUI.getState().notify;
  const big = files.find((f) => f.size > MAX_FILE_MB * 1024 * 1024);
  if (big) {
    notify(`“${big.name}” is over ${MAX_FILE_MB} MB.`);
    return [];
  }
  if (files.length + already > MAX_FILES) {
    notify(`Up to ${MAX_FILES} files at a time.`);
    return [];
  }
  return files;
}

/** A button that opens the file picker. */
export function PickFiles({ onPick, children, className }: { onPick: (files: FileList | null) => void; children: ReactNode; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          onPick(e.target.files);
          e.target.value = "";
        }}
      />
      <Button type="button" size="sm" variant="ghost" className={className} onClick={() => input.current?.click()}>
        {children}
      </Button>
    </>
  );
}

/** Files, each downloaded with a click; the uploader or a manager can delete one. */
export function FileItems({ task, files }: { task: Task; files: Attachment[] }) {
  const { members, downloadAttachment, deleteAttachment } = useStore();
  const { user, canManage } = usePermissions();
  if (!files.length) return null;
  return (
    <ul className="mt-1.5 space-y-1">
      {files.map((f) => {
        const Icon = f.mimeType.startsWith("image/") ? ImageIcon : FileText;
        const by = members.find((m) => m.id === f.uploadedById);
        return (
          <li key={f.id} className="group flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm">
            <Icon size={16} className="shrink-0 text-muted" />
            <button onClick={() => void downloadAttachment(task.id, f)} className="min-w-0 flex-1 truncate text-left hover:underline" title={`Download ${f.fileName}`}>
              {f.fileName}
            </button>
            <span className="shrink-0 text-xs text-muted">
              {fmtBytes(f.size)}
              {by ? ` · ${by.name.split(" ")[0]}` : ""}
            </span>
            {(f.uploadedById === user?.id || canManage) && (
              <button
                onClick={() => confirm(`Delete “${f.fileName}”?`) && deleteAttachment(task.id, f.id)}
                className="text-muted hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label={`Delete ${f.fileName}`}
              >
                <X size={14} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The task's own files, apart from those on comments. Drop files on it or pick them. */
export function TaskFiles({ task }: { task: Task }) {
  const uploadFiles = useStore((s) => s.uploadFiles);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const files = task.attachments.filter((a) => !a.commentId);
  const upload = async (list: FileList | null) => {
    const accepted = acceptFiles(list);
    if (!accepted.length) return;
    setBusy(true);
    await uploadFiles(task.id, accepted);
    setBusy(false);
  };
  return (
    <section
      className={cn("mt-6 rounded-xl", over && "outline-2 outline-offset-4 outline-dashed outline-accent")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void upload(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">Files</h3>
        <PickFiles onPick={(list) => void upload(list)} className="ml-auto">
          <Paperclip size={14} /> {busy ? "Uploading…" : "Attach files"}
        </PickFiles>
      </div>
      <FileItems task={task} files={files} />
      {!files.length && <p className="text-xs text-muted">Drop files here or attach them, up to {MAX_FILE_MB} MB each.</p>}
    </section>
  );
}
