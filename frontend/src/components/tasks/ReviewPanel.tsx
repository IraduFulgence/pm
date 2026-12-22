"use client";

import { formatDistanceToNow } from "date-fns";
import { Check, Eye, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Avatar, Button, Textarea, useSubmit } from "@/components/ui";
import type { Task } from "@/lib/types";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

/** Where the task stands in its review, and the reviewer's decision. */
export function ReviewPanel({ task }: { task: Task }) {
  const { members, approveTask, requestChanges } = useStore();
  const askReview = useUI((s) => s.askReview);
  const { user, canManage, canWorkOn } = usePermissions();
  const { busy, submit } = useSubmit();
  const [note, setNote] = useState("");
  const reviewer = members.find((m) => m.id === task.reviewerId);
  const staffOwner = canWorkOn(task) && !canManage;

  if (task.status === "review") {
    const deciding = task.reviewerId === user?.id || canManage;
    return (
      <section aria-label="Review" className="mt-4 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
        <div className="flex items-center gap-2 text-sm">
          <Eye size={16} className="shrink-0 text-violet-600 dark:text-violet-400" />
          {reviewer ? (
            <span>
              Waiting for review by <b>{reviewer.id === user?.id ? "you" : reviewer.name}</b>
              {task.reviewRequestedAt && <span className="text-muted"> · {formatDistanceToNow(new Date(task.reviewRequestedAt), { addSuffix: true })}</span>}
            </span>
          ) : (
            <span>Waiting for review</span>
          )}
          {staffOwner && (
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => askReview(task.id)}>
              Change
            </Button>
          )}
        </div>
        {deciding && (
          <div className="mt-3 grid gap-2">
            <Textarea rows={2} maxLength={10_000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Feedback: required to ask for changes, optional to approve" aria-label="Review feedback" />
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" disabled={busy || !note.trim()} onClick={() => void submit(() => requestChanges(task.id, note.trim()), () => setNote(""))}>
                <RotateCcw size={14} /> Ask for changes
              </Button>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => void submit(() => approveTask(task.id, note.trim()), () => setNote(""))}>
                <Check size={14} /> Approve and mark done
              </Button>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (task.status === "done" && reviewer)
    return (
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Avatar member={reviewer} size={18} /> Reviewed by {reviewer.name}
      </p>
    );

  if (staffOwner)
    return (
      <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
        <span className="flex-1 text-muted">Finished? Send it to a reviewer, who marks it done.</span>
        <Button size="sm" onClick={() => askReview(task.id)}>
          <Eye size={14} /> Send for review
        </Button>
      </div>
    );
  return null;
}
