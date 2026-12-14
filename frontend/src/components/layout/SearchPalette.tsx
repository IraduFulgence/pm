"use client";

import { useRouter } from "next/navigation";
import { FolderKanban, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Modal } from "@/components/ui";
import { useStore, taskKeyOf } from "@/store/useStore";
import { useUI } from "@/store/useUI";
import { statusDot } from "@/lib/utils";

export function SearchPalette() {
  const { searchOpen, setSearchOpen, openTask } = useUI();
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const router = useRouter();
  const [q, setQ] = useState("");

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return { projects: projects.slice(0, 4), tasks: tasks.slice(0, 6) };
    return {
      projects: projects.filter((p) => p.name.toLowerCase().includes(term) || p.key.toLowerCase().includes(term)).slice(0, 5),
      tasks: tasks
        .filter((t) => t.title.toLowerCase().includes(term) || taskKeyOf(t, projects).toLowerCase().includes(term) || t.labels.some((l) => l.includes(term)))
        .slice(0, 10),
    };
  }, [q, tasks, projects]);

  const close = () => {
    setSearchOpen(false);
    setQ("");
  };

  return (
    <Modal open={searchOpen} onClose={close} title="Search">
      <div className="flex items-center gap-2 rounded-lg border border-line px-3">
        <Search size={16} className="text-muted" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by title, key (e.g. WEB-3) or label"
          className="h-10 w-full bg-transparent text-sm outline-none"
        />
      </div>
      {results.projects.length > 0 && <div className="mt-4 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Projects</div>}
      {results.projects.map((p) => (
        <button
          key={p.id}
          onClick={() => {
            router.push(`/projects/${p.id}`);
            close();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2"
        >
          <FolderKanban size={16} style={{ color: p.color }} />
          {p.name}
          <span className="ml-auto text-xs text-muted">{p.key}</span>
        </button>
      ))}
      {results.tasks.length > 0 && <div className="mt-4 mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Tasks</div>}
      {results.tasks.map((t) => (
        <button
          key={t.id}
          onClick={() => {
            openTask(t.id);
            close();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot(t.status)}`} />
          <span className="truncate">{t.title}</span>
          <span className="ml-auto shrink-0 text-xs text-muted">{taskKeyOf(t, projects)}</span>
        </button>
      ))}
      {!results.tasks.length && !results.projects.length && <p className="mt-6 text-center text-sm text-muted">No matches for “{q}”.</p>}
    </Modal>
  );
}
