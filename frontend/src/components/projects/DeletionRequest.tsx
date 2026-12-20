"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Card, Field, Modal, Textarea, useSubmit } from "@/components/ui";
import type { Project } from "@/lib/types";
import { fmtDate } from "@/lib/utils";
import { usePermissions } from "@/store/useAuth";
import { useStore } from "@/store/useStore";

const confirmDelete = (project: Project) => confirm(`Delete “${project.name}” and all of its tasks, milestones, expenses and risks? This can't be undone.`);

/** Deletes a project for admins; project managers ask an admin to do it. */
export function DeleteProjectButton({ project }: { project: Project }) {
  const { deleteProject } = useStore();
  const { isAdmin, canManage } = usePermissions();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  if (!canManage || (!isAdmin && project.deletionRequestedAt)) return null;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={isAdmin ? "Delete project" : "Request deletion"}
        title={isAdmin ? "Delete project" : "Request deletion"}
        onClick={() => {
          if (!isAdmin) return setAsking(true);
          if (!confirmDelete(project)) return;
          void deleteProject(project.id);
          router.push("/projects");
        }}
      >
        <Trash2 size={16} />
      </Button>
      {asking && <RequestModal project={project} onClose={() => setAsking(false)} />}
    </>
  );
}

function RequestModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const { requestDeletion } = useStore();
  const { busy, submit } = useSubmit();
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} title={`Request deletion of ${project.name}`}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(() => requestDeletion(project.id, reason.trim()), onClose);
        }}
      >
        <p className="text-sm text-muted">An admin has to approve this. Until then the project stays as it is and everyone can keep working.</p>
        <Field label="Reason (optional)">
          <Textarea autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why should it be deleted?" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** A pending request: admins decide here, project managers can withdraw it. Nothing without one. */
export function DeletionRequestBanner({ project, linked }: { project: Project; linked?: boolean }) {
  const { members, deleteProject, cancelDeletion } = useStore();
  const { user, isAdmin, canManage } = usePermissions();
  const router = useRouter();
  const { busy, submit } = useSubmit();
  if (!canManage || !project.deletionRequestedAt) return null;
  const by = project.deletionRequestedById === user?.id ? "You" : (members.find((m) => m.id === project.deletionRequestedById)?.name ?? "A former member");
  const name = linked ? (
    <Link href={`/projects/${project.id}`} className="underline underline-offset-2">
      {project.name}
    </Link>
  ) : (
    "this project"
  );
  return (
    <Card className="mb-4 flex flex-col gap-3 border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">
          {by} asked to delete {name} on {fmtDate(project.deletionRequestedAt, "d MMM yyyy")}
        </p>
        <p className="break-words text-muted">{project.deletionReason || (isAdmin && "No reason given.")}</p>
        {!isAdmin && <p className="text-muted">Waiting for an admin to decide.</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" disabled={busy} onClick={() => void submit(() => cancelDeletion(project.id), () => {})}>
          {isAdmin ? "Keep project" : "Withdraw request"}
        </Button>
        {isAdmin && (
          <Button
            size="sm"
            variant="danger"
            disabled={busy}
            onClick={() => {
              if (!confirmDelete(project)) return;
              void deleteProject(project.id);
              if (!linked) router.push("/projects");
            }}
          >
            Approve and delete
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Every request waiting for an admin. */
export function PendingDeletions() {
  const projects = useStore((s) => s.projects);
  const { isAdmin } = usePermissions();
  if (!isAdmin) return null;
  return projects.filter((p) => p.deletionRequestedAt).map((p) => <DeletionRequestBanner key={p.id} project={p} linked />);
}
