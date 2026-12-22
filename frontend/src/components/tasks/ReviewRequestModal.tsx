"use client";

import { useState } from "react";
import { Button, Field, Modal, Select, Textarea, useSubmit } from "@/components/ui";
import { isOnProject } from "@/lib/permissions";
import type { Member, Project, Task } from "@/lib/types";
import { useCurrentUser } from "@/store/useAuth";
import { useStore } from "@/store/useStore";
import { useUI } from "@/store/useUI";

/** Who can review a task: the project's team and the organization's admins, other than its assignee and you. */
export function reviewersFor(task: Task, project: Project | undefined, members: Member[], me: string | undefined) {
  return members.filter((m) => m.id !== task.assigneeId && m.id !== me && ((project && isOnProject(m.id, project)) || m.role === "admin"));
}

/** Staff pick who checks their work; the task then waits in Review. */
export function ReviewRequestModal() {
  const { reviewTaskId, askReview } = useUI();
  const task = useStore((s) => s.tasks.find((t) => t.id === reviewTaskId));
  return task ? <ReviewRequestForm key={task.id} task={task} onClose={() => askReview(null)} /> : null;
}

function ReviewRequestForm({ task, onClose }: { task: Task; onClose: () => void }) {
  const { members, projects, requestReview } = useStore();
  const notify = useUI((s) => s.notify);
  const user = useCurrentUser();
  const { busy, submit } = useSubmit();
  const reviewers = reviewersFor(
    task,
    projects.find((p) => p.id === task.projectId),
    members,
    user?.id,
  );
  // The last reviewer is the likely one, unless they can't be chosen any more
  const [reviewerId, setReviewerId] = useState(reviewers.some((m) => m.id === task.reviewerId) ? task.reviewerId! : "");
  const [note, setNote] = useState("");
  const again = task.status === "review";
  return (
    <Modal open onClose={onClose} title={again ? "Change the reviewer" : "Send for review"}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const name = members.find((m) => m.id === reviewerId)?.name;
          void submit(
            () => requestReview(task.id, reviewerId, note.trim()),
            () => {
              onClose();
              notify(`Sent to ${name} for review. They'll approve it or ask for changes.`);
            },
          );
        }}
      >
        <p className="text-sm text-muted">
          <span className="font-medium text-fg">{task.title}</span> moves to Review. Your reviewer gets an email, and marks it done or sends it back with what to change.
        </p>
        <Field label="Reviewer">
          <Select required autoFocus value={reviewerId} onChange={(e) => setReviewerId(e.target.value)}>
            <option value="" disabled>
              Choose someone…
            </option>
            {reviewers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.title ? ` · ${m.title}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        {!reviewers.length && <p className="text-sm text-amber-600">Nobody else is on this project&apos;s team. Ask your project manager to add a reviewer.</p>}
        <Field label="Note for the reviewer (optional)">
          <Textarea rows={3} maxLength={10_000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed, what to look at…" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !reviewerId}>
            {again ? "Change reviewer" : "Send for review"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
