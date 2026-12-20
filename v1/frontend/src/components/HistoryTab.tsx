/** History tab: grouped runs, search/filters, playback, delete, reload into editor. */

import { useCallback, useEffect, useState } from "react";
import * as api from "../api";
import type { HistoryGroup, HistoryStats, Run } from "../types";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon, Modal, Panel, Select, Spinner } from "./ui";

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
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistoryTab({ voices, onReloadIntoEditor, onStatsChanged, toast }: Props) {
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
      const [{ groups: groupList }, stats] = await Promise.all([
        api.getHistoryGroups(query, voiceFilter, fileFilter, sort),
        api.getHistoryStats(),
      ]);
      setGroups(groupList);
      setStats(stats);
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
    <div className="space-y-4">
      <Panel title="Library">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-44 flex-1">
            <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-600" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompts and voices…"
              className="w-full rounded-lg border border-ink-600 bg-ink-850 py-2 pr-3 pl-9 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-flame-500 focus:outline-none"
            />
          </div>
          <Select value={voiceFilter} onChange={(e) => setVoiceFilter(e.target.value)} className="w-36">
            <option value="All voices">All voices</option>
            <option value="Unknown">Unknown</option>
            {voices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={fileFilter} onChange={(e) => setFileFilter(e.target.value as typeof fileFilter)} className="w-36">
            {FILE_FILTERS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-36">
            {SORTS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        {stats ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge>
              {stats.generations} generation{stats.generations === 1 ? "" : "s"}
            </Badge>
            <Badge>{stats.unique_prompts} unique prompts</Badge>
            <Badge>{formatDuration(stats.total_duration_s)} total audio</Badge>
            <Badge tone="gold">avg {formatDuration(stats.avg_duration_s)}</Badge>
          </div>
        ) : null}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Prompt groups */}
        <section className="flex min-h-72 flex-col rounded-xl border border-ink-700 bg-ink-900">
          <header className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
            <h2 className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">
              Prompt groups {groups ? `(${groups.length})` : ""}
            </h2>
            <Button size="sm" loading={loading} onClick={() => void refresh()}>
              Refresh
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {groups === null ? (
              <div className="flex h-32 items-center justify-center text-xs text-zinc-600">
                <Spinner /> loading…
              </div>
            ) : groups.length === 0 ? (
              <div className="flex h-32 flex-col items-center justify-center gap-2 text-center">
                <Icon name="clock" className="h-5 w-5 text-zinc-600" />
                <p className="text-xs text-zinc-600">No history yet — generate something first.</p>
              </div>
            ) : (
              <ul className="space-y-1">
                {groups.map((group) => (
                  <li key={group.prompt_key}>
                    <button
                      onClick={() => setSelectedGroup(group.prompt_key)}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                        selectedGroup === group.prompt_key
                          ? "border-flame-500/50 bg-flame-500/10"
                          : "border-ink-700/60 hover:border-ink-500 hover:bg-ink-800"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        <span>{formatDate(group.last_at)}</span>
                        <span className="text-ink-500">·</span>
                        <span>
                          {group.runs} run{group.runs === 1 ? "" : "s"}
                        </span>
                        {group.files_missing ? (
                          <Badge tone="amber">missing file</Badge>
                        ) : null}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-xs leading-snug text-zinc-300">{group.prompt}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Runs of selected group */}
        <section className="flex min-h-72 flex-col rounded-xl border border-ink-700 bg-ink-900">
          <header className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
            <h2 className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">Runs</h2>
            {runs?.length ? <span className="text-[11px] text-zinc-600">{runs.length} in group</span> : null}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {runs === null ? (
              <div className="flex h-32 flex-col items-center justify-center gap-2 px-6 text-center">
                <Icon name="clock" className="h-5 w-5 text-zinc-600" />
                <p className="text-xs text-zinc-500">
                  Select a prompt group to see every voice and generation recorded for it, replay the audio and
                  manage entries.
                </p>
              </div>
            ) : (
              <ul className="space-y-1">
                {runs.map((run) => (
                  <li key={run.id}>
                    <button
                      onClick={() => setSelectedRun(run)}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                        selectedRun?.id === run.id
                          ? "border-flame-500/50 bg-flame-500/10"
                          : "border-ink-700/60 hover:border-ink-500 hover:bg-ink-800"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                        <span className="font-medium text-zinc-400">{run.voice}</span>
                        <Badge>{run.speed.toFixed(2)}x</Badge>
                        <Badge>{run.device === "cuda" ? "GPU" : "CPU"}</Badge>
                        <span>{formatDate(run.created_at)}</span>
                        {run.available ? <Badge tone="live">{formatDuration(run.duration_s)}</Badge> : <Badge tone="danger">missing</Badge>}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {selectedRun ? (
        <Panel
          title="Run detail"
          actions={
            <div className="flex gap-2">
              <Button size="sm" onClick={() => onReloadIntoEditor(selectedRun)}>
                Load into editor
              </Button>
              <Button size="sm" onClick={() => setDeleteTarget(selectedRun)}>
                <Icon name="trash" className="h-3.5 w-3.5" /> Entry
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteTarget(selectedRun)}>
                Entry + file
              </Button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="max-h-32 overflow-y-auto rounded-lg bg-ink-850 px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-zinc-300">
              {selectedRun.prompt}
            </p>
            {selectedRun.available ? (
              <AudioPlayer src={selectedRun.audio_url} downloadUrl={selectedRun.download_url} compact />
            ) : (
              <p className="text-xs text-red-400">Audio file missing on disk.</p>
            )}
          </div>
        </Panel>
      ) : null}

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
              Delete entry + audio file
            </Button>
          </>
        }
      >
        <p className="text-sm text-zinc-400">
          Delete this run ({deleteTarget?.voice}, {formatDate(deleteTarget?.created_at ?? "")}) from history?
          Deleting the entry keeps the WAV file on disk; deleting the entry plus file removes both permanently.
        </p>
      </Modal>
    </div>
  );
}
