/** Library: grouped generation history — always-visible rail on desktop, tab on mobile. */

import { useCallback, useEffect, useState } from "react";
import * as api from "../api";
import type { HistoryGroup, HistoryStats, Run } from "../types";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon, Modal, Select, Spinner } from "./ui";

interface Props {
  voices: string[];
  onReloadIntoEditor: (run: Run) => void;
  onStatsChanged: () => void;
  toast: (kind: "success" | "error" | "info", message: string) => void;
}

const FILE_FILTERS = ["Any file", "Available audio", "Missing audio"] as const;
const SORTS = ["Newest first", "Oldest first"] as const;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LibraryPanel({ voices, onReloadIntoEditor, onStatsChanged, toast }: Props) {
  const [query, setQuery] = useState("");
  const [voiceFilter, setVoiceFilter] = useState("All voices");
  const [fileFilter, setFileFilter] = useState<(typeof FILE_FILTERS)[number]>("Any file");
  const [sort, setSort] = useState<(typeof SORTS)[number]>("Newest first");
  const [groups, setGroups] = useState<HistoryGroup[] | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [selectedRun, setSelectedRun] = useState<Run | null>(null);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Run | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [{ groups: groupList }, statsData] = await Promise.all([
        api.getHistoryGroups(query, voiceFilter, fileFilter, sort),
        api.getHistoryStats(),
      ]);
      setGroups(groupList);
      setStats(statsData);
      if (!groupList.some((g) => g.prompt_key === selectedGroup)) setSelectedGroup(null);
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [query, voiceFilter, fileFilter, sort, selectedGroup, toast]);

  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, voiceFilter, fileFilter, sort]);

  useEffect(() => {
    if (!selectedGroup) {
      setRuns(null);
      setSelectedRun(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { runs: groupRuns } = await api.getGroupRuns(selectedGroup);
        if (cancelled) return;
        setRuns(groupRuns);
        setSelectedRun(groupRuns[0] ?? null);
      } catch (err) {
        if (!cancelled) toast("error", err instanceof Error ? err.message : "Failed to load runs");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedGroup, toast]);

  async function confirmDelete(deleteFile: boolean) {
    if (!deleteTarget) return;
    try {
      const { message } = await api.deleteRun(deleteTarget.id, deleteFile);
      toast("success", message);
      setDeleteTarget(null);
      if (selectedRun?.id === deleteTarget.id) setSelectedRun(null);
      await refresh();
      onStatsChanged();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {/* ── Filters ─────────────────────────────────────────────── */}
      <div className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <div className="p-4">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-dim" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompts and voices…"
              className="w-full rounded-xl border border-line bg-surface2 py-2 pr-3 pl-9 text-sm text-ink transition-colors duration-200 placeholder:text-dim focus:border-gold/50 focus:outline-none"
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Select value={voiceFilter} onChange={(e) => setVoiceFilter(e.target.value)} className="!block">
              <option value="All voices">All voices</option>
              <option value="Unknown">Unknown</option>
              {voices.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </Select>
            <Select value={fileFilter} onChange={(e) => setFileFilter(e.target.value as typeof fileFilter)}>
              {FILE_FILTERS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              {SORTS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
            <Button size="sm" loading={loading} onClick={() => void refresh()} className="!justify-center">
              <Icon name="refresh" className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
          {stats ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge>
                <span className="font-mono">{stats.generations}</span> generations
              </Badge>
              <Badge>{formatDuration(stats.total_duration_s)} audio</Badge>
              <Badge tone="gold">avg {formatDuration(stats.avg_duration_s)}</Badge>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Prompt groups ───────────────────────────────────────── */}
      <section className="flex min-h-0 flex-1 flex-col rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Prompt Groups</span>
          {groups ? <span className="font-mono text-[11px] text-dim">{groups.length}</span> : null}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {groups === null ? (
            <div className="flex h-24 items-center justify-center gap-2 text-xs text-dim">
              <Spinner /> loading…
            </div>
          ) : groups.length === 0 ? (
            <div className="flex flex-col items-center gap-2.5 py-10 text-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-gold/8 text-gold">
                <Icon name="clock" className="h-4 w-4" />
              </span>
              <p className="font-serif text-base italic text-dim">Nothing spoken yet.</p>
              <p className="text-xs text-dim">Generate something and it will be remembered here.</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {groups.map((group) => {
                const isSel = selectedGroup === group.prompt_key;
                return (
                  <li key={group.prompt_key}>
                    <button
                      onClick={() => setSelectedGroup(group.prompt_key)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 ${
                        isSel
                          ? "border-gold/45 bg-gold/8"
                          : "border-transparent hover:border-line hover:bg-surface2"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-dim">
                        <span>{formatDate(group.last_at)}</span>
                        <span className="text-line2">·</span>
                        <span className="font-mono">
                          {group.runs} run{group.runs === 1 ? "" : "s"}
                        </span>
                        {group.files_missing ? <Badge tone="amber">missing</Badge> : null}
                      </div>
                      <div className="mt-1 line-clamp-2 font-serif text-[15px] leading-snug text-ink">
                        {group.prompt}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ── Runs of selected group ────────────────────────────────── */}
      {runs !== null && runs.length > 0 ? (
        <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <span className="label-caps">Runs</span>
            <span className="font-mono text-[11px] text-dim">{runs.length} in group</span>
          </header>
          <div className="max-h-72 space-y-1 overflow-y-auto p-3">
            {runs.map((run) => {
              const isSel = selectedRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  onClick={() => setSelectedRun(run)}
                  className={`w-full rounded-xl border px-3.5 py-2 text-left transition-all duration-200 ${
                    isSel ? "border-gold/45 bg-gold/8" : "border-transparent hover:border-line hover:bg-surface2"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-dim">
                    <span className="font-medium text-muted">{run.voice}</span>
                    <span className="font-mono">{run.speed.toFixed(2)}x</span>
                    <span className="font-mono">{run.device === "cuda" ? "GPU" : "CPU"}</span>
                    {run.available ? (
                      <span className="font-mono text-live">{formatDuration(run.duration_s)}</span>
                    ) : (
                      <Badge tone="danger">missing</Badge>
                    )}
                    <span className="ml-auto">{formatDate(run.created_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ── Selected run detail ──────────────────────────────────── */}
      {selectedRun ? (
        <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
          <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
            <span className="label-caps">Run Detail</span>
            <div className="flex gap-1.5">
              <Button size="sm" onClick={() => onReloadIntoEditor(selectedRun)}>
                Load into editor
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteTarget(selectedRun)}>
                <Icon name="trash" className="h-3.5 w-3.5" />
              </Button>
            </div>
          </header>
          <div className="space-y-3 p-5">
            <p className="max-h-28 overflow-y-auto rounded-2xl border border-line bg-surface2 px-3.5 py-3 font-serif text-sm leading-relaxed whitespace-pre-wrap text-muted">
              {selectedRun.prompt}
            </p>
            {selectedRun.available ? (
              <AudioPlayer src={selectedRun.audio_url} downloadUrl={selectedRun.download_url} compact />
            ) : (
              <p className="text-xs text-danger">Audio file missing on disk.</p>
            )}
          </div>
        </section>
      ) : null}

      {/* ── Delete modal ─────────────────────────────────────────── */}
      <Modal
        open={deleteTarget !== null}
        title="Delete history entry"
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmDelete(false)}>
              Delete entry
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete(true)}>
              Entry + audio file
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Delete this run ({deleteTarget?.voice}, {formatDate(deleteTarget?.created_at ?? "")}) from history?
          Deleting the entry keeps the WAV file on disk; deleting the entry plus file removes both permanently.
        </p>
      </Modal>
    </div>
  );
}
