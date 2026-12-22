"use client";

import { formatDistanceToNow } from "date-fns";
import { Check, Paperclip, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Textarea, useSubmit } from "@/components/ui";
import type { Comment, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { FileItems, PickFiles, acceptFiles } from "./Files";

/** Comments in threads one level deep: replies sit under the comment they answer. */
export function Comments({ task }: { task: Task }) {
  const threads = task.comments.filter((c) => !c.parentId);
  return (
    <section className="mt-6 pb-6">
      <h3 className="mb-2 text-sm font-semibold">Comments</h3>
      <ul className="space-y-4">
        {threads.map((c) => (
          <Thread key={c.id} task={task} comment={c} replies={task.comments.filter((r) => r.parentId === c.id)} />
        ))}
      </ul>
      <CommentForm task={task} />
    </section>
  );
}

function Thread({ task, comment, replies }: { task: Task; comment: Comment; replies: Comment[] }) {
  const [replying, setReplying] = useState(false);
  return (
    <li>
      <CommentItem task={task} comment={comment} onReply={() => setReplying(true)} />
      {(replies.length > 0 || replying) && (
        <ul className="mt-2 space-y-2 border-l-2 border-line pl-3 sm:ml-9">
          {replies.map((r) => (
            <li key={r.id}>
              <CommentItem task={task} comment={r} onReply={() => setReplying(true)} small />
            </li>
          ))}
          {replying && (
            <li>
              <CommentForm task={task} parentId={comment.id} onDone={() => setReplying(false)} />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

const KINDS = {
  approved: { label: "Approved", icon: Check, cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  changes_requested: { label: "Asked for changes", icon: RotateCcw, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
} as const;

function CommentItem({ task, comment: c, onReply, small }: { task: Task; comment: Comment; onReply: () => void; small?: boolean }) {
  const { members, editComment, deleteComment } = useStore();
  const { user, canManage } = usePermissions();
  const { busy, submit } = useSubmit();
  const [editing, setEditing] = useState<string | null>(null);
  const author = members.find((m) => m.id === c.authorId);
  const mine = c.authorId === user?.id;
  const kind = c.kind !== "comment" ? KINDS[c.kind] : null;
  const files = task.attachments.filter((a) => a.commentId === c.id);
  return (
    <div className="flex gap-2.5">
      <Avatar member={author} size={small ? 24 : 28} />
      <div className="min-w-0 flex-1">
        <div className="rounded-lg bg-surface-2 px-3 py-2">
          <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="font-medium">{author?.name ?? "Former member"}</span>
            {kind && (
              <Badge className={kind.cls}>
                <kind.icon size={11} className="mr-0.5 inline" />
                {kind.label}
              </Badge>
            )}
            <span className="text-muted">
              {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
              {c.editedAt && " · edited"}
            </span>
          </div>
          {editing !== null ? (
            <form
              className="mt-1 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.trim()) return;
                void submit(
                  () => editComment(task.id, c.id, editing.trim()),
                  () => setEditing(null),
                );
              }}
            >
              <Textarea autoFocus rows={2} maxLength={10_000} value={editing} onChange={(e) => setEditing(e.target.value)} aria-label="Edit comment" />
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" variant="primary" disabled={busy}>
                  Save
                </Button>
              </div>
            </form>
          ) : (
            c.body && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{c.body}</p>
          )}
          <FileItems task={task} files={files} />
        </div>
        <div className="mt-0.5 flex gap-3 px-1 text-xs text-muted">
          <button onClick={onReply} className="hover:text-fg">
            Reply
          </button>
          {mine && editing === null && (
            <button onClick={() => setEditing(c.body)} className="hover:text-fg">
              Edit
            </button>
          )}
          {(mine || canManage) && (
            <button
              onClick={() => confirm(c.parentId ? "Delete this reply?" : "Delete this comment, its replies and its files?") && deleteComment(task.id, c.id)}
              className="hover:text-rose-600"
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A new comment, or a reply when `parentId` is set; files can come with it. */
function CommentForm({ task, parentId, onDone }: { task: Task; parentId?: string; onDone?: () => void }) {
  const addComment = useStore((s) => s.addComment);
  const { busy, submit } = useSubmit();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  return (
    <form
      className={cn("flex flex-col gap-2", !parentId && "mt-3")}
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim() && !files.length) return;
        void submit(
          () => addComment(task.id, { body: body.trim(), parentId, files }),
          () => {
            setBody("");
            setFiles([]);
            onDone?.();
          },
        );
      }}
    >
      <Textarea
        autoFocus={!!parentId}
        rows={2}
        maxLength={10_000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={parentId ? "Write a reply…" : "Write a comment…"}
        aria-label={parentId ? "Reply" : "Comment"}
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}${i}`} className="flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-2.5 pr-1 text-xs">
              {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="rounded-full p-0.5 text-muted hover:text-fg">
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <PickFiles onPick={(list) => setFiles([...files, ...acceptFiles(list, files.length)])}>
          <Paperclip size={14} /> Attach
        </PickFiles>
        <div className="ml-auto flex gap-2">
          {onDone && (
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary" size="sm" disabled={busy || (!body.trim() && !files.length)}>
            {busy && files.length ? "Uploading…" : parentId ? "Reply" : "Comment"}
          </Button>
        </div>
      </div>
    </form>
  );
}
