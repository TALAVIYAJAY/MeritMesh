"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Clock, Filter, Link2, X } from "lucide-react";

import AuditPanel from "@/components/AuditPanel";
import NetworkCharts from "@/components/NetworkCharts";
import type {
  AgentProfile,
  AuditIntegrity,
  AuditLog,
  GlobalCronInfo,
  TaskRecord,
  TrustEvent,
} from "@/types/mesh";

interface AnalyticsPanelProps {
  agents: AgentProfile[];
  tasks: TaskRecord[];
  trustEvents: TrustEvent[];
  auditLogs: AuditLog[];
  auditIntegrity: AuditIntegrity;
  globalCron: GlobalCronInfo;
}

const EVENT_LABELS: Record<string, string> = {
  task_verified: "Task Verified",
  bad_work: "Bad Work Rejected",
  impersonation: "Impersonation Blocked",
  fake_review: "Fake Review Blocked",
};

type SourceFilter = "all" | "manual" | "cron" | "test";
type TimeFilter = "all" | "1h" | "today" | "7d";

function classifySource(ev: TrustEvent): "manual" | "cron" | "test" {
  if (ev.task_mode === "autonomous_cron") return "cron";
  if (
    ev.task_mode === "attack_bad_work" ||
    ["impersonation", "fake_review", "bad_work"].includes(ev.event_type)
  ) {
    return "test";
  }
  return "manual";
}

function sourceBadge(src: "manual" | "cron" | "test") {
  if (src === "cron") return { label: "Cron", cls: "bg-sky-500/15 text-sky-300" };
  if (src === "test") return { label: "Test", cls: "bg-rose-500/15 text-rose-300" };
  return { label: "Manual", cls: "bg-blue-500/15 text-blue-300" };
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default function AnalyticsPanel({
  agents,
  tasks,
  trustEvents,
  auditLogs,
  auditIntegrity,
  globalCron,
}: AnalyticsPanelProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [expandedCronTaskId, setExpandedCronTaskId] = useState<string | null>(null);

  const mainAgents = agents.filter((a) => !a.is_sybil);

  const filteredEvents = useMemo(() => {
    const nowMs = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return trustEvents.filter((ev) => {
      if (selectedJobId && ev.task_id !== selectedJobId) return false;
      if (sourceFilter !== "all" && classifySource(ev) !== sourceFilter) return false;
      if (agentFilter !== "all" && ev.agent_id !== agentFilter) return false;

      if (timeFilter !== "all") {
        const ts = new Date(ev.created_at).getTime();
        if (!Number.isNaN(ts)) {
          if (timeFilter === "1h" && nowMs - ts > 60 * 60 * 1000) return false;
          if (timeFilter === "today" && ts < startOfToday.getTime()) return false;
          if (timeFilter === "7d" && nowMs - ts > 7 * 24 * 60 * 60 * 1000) return false;
        }
      }
      return true;
    });
  }, [trustEvents, sourceFilter, agentFilter, timeFilter, selectedJobId]);

  const recentDeltas = [...filteredEvents].reverse().slice(-14);
  const gainsCount = filteredEvents.filter((e) => e.delta > 0).length;
  const penaltyCount = filteredEvents.filter((e) => e.delta < 0).length;
  const blockedZeroCount = filteredEvents.filter((e) => e.delta === 0).length;
  const hasActiveFilter =
    sourceFilter !== "all" || agentFilter !== "all" || timeFilter !== "all" || selectedJobId !== null;

  function clearFilters() {
    setSourceFilter("all");
    setAgentFilter("all");
    setTimeFilter("all");
    setSelectedJobId(null);
  }

  return (
    <div className="space-y-5">
      {/* Row 1: Trust Scores Bar Chart + Activity Breakdown Donut */}
      <NetworkCharts agents={agents} tasks={tasks} trustEvents={trustEvents} />

      {/* Row 2: Trust Score Trend Line Graph + Filterable Scrollable History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Trust Score Trend &amp; History</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                ↑ {gainsCount} gains
              </span>
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-300">
                ↓ {penaltyCount} penalties
              </span>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-semibold text-slate-300">
                {blockedZeroCount} blocked
              </span>
            </div>
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All Sources</option>
              <option value="manual">Manual Tasks</option>
              <option value="test">Security Tests</option>
            </select>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All Agents</option>
              {mainAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value as TimeFilter)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All Time</option>
              <option value="1h">Last 1 Hour</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
            </select>
            {hasActiveFilter && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                <X className="h-3 w-3" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Active Job Link Filter Chip */}
        {selectedJobId && (
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-xs text-indigo-200">
            <Link2 className="h-3.5 w-3.5" />
            Showing connected events for <strong>#{selectedJobId.slice(-6)}</strong>
            <button onClick={() => setSelectedJobId(null)} className="hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Smooth SVG Trust Score Line Graph */}
        {recentDeltas.length > 0 &&
          (() => {
            const w = 640;
            const h = 150;
            const padL = 34;
            const padR = 16;
            const padT = 14;
            const padB = 20;
            const innerW = w - padL - padR;
            const innerH = h - padT - padB;
            const toX = (i: number) =>
              recentDeltas.length === 1
                ? padL + innerW / 2
                : padL + (i / (recentDeltas.length - 1)) * innerW;
            const toY = (score: number) =>
              padT + innerH - (Math.max(0, Math.min(100, score)) / 100) * innerH;

            const points = recentDeltas.map((ev, i) => ({
              x: toX(i),
              y: toY(ev.score_after),
              ev,
            }));
            const linePath = points
              .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(" ");
            const areaPath =
              points.length > 1
                ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
                : "";
            const y30 = toY(30);

            return (
              <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-slate-300">
                    Trust Trajectory (oldest → newest)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span className="inline-block h-0.5 w-3 border-t border-dashed border-rose-400" />
                    Auto-pause line (30)
                  </span>
                </div>
                <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full">
                  <defs>
                    <linearGradient id="analyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[100, 50, 0].map((val) => {
                    const y = toY(val);
                    return (
                      <g key={val}>
                        <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#1e293b" strokeWidth="1" />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize="10">
                          {val}
                        </text>
                      </g>
                    );
                  })}
                  <line
                    x1={padL}
                    y1={y30}
                    x2={w - padR}
                    y2={y30}
                    stroke="#fb7185"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    opacity="0.7"
                  />
                  {areaPath && <path d={areaPath} fill="url(#analyticsAreaGrad)" />}
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#60a5fa"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {points.map((p) => {
                    const dotColor =
                      p.ev.delta < 0 ? "#f43f5e" : p.ev.delta > 0 ? "#10b981" : "#94a3b8";
                    return (
                      <circle
                        key={p.ev.id}
                        cx={p.x}
                        cy={p.y}
                        r="4.2"
                        fill={dotColor}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                      >
                        <title>
                          {`${p.ev.agent_id}: ${p.ev.score_before} → ${p.ev.score_after} (${p.ev.delta >= 0 ? `+${p.ev.delta}` : p.ev.delta})`}
                        </title>
                      </circle>
                    );
                  })}
                </svg>
              </div>
            );
          })()}

        {/* Scrollable Trust Score History */}
        {filteredEvents.length === 0 ? (
          <p className="py-5 text-center text-xs text-slate-400">
            {hasActiveFilter ? "No events match these filters." : "No trust updates yet."}
          </p>
        ) : (
          <div className="max-h-[280px] overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/40 p-2 sm:p-3">
            {/* Mobile cards */}
            <div className="space-y-2 md:hidden">
              {filteredEvents.map((ev) => {
                const src = sourceBadge(classifySource(ev));
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{ev.agent_id}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                          ev.delta < 0
                            ? "bg-rose-500/20 text-rose-300"
                            : ev.delta > 0
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {ev.delta > 0 ? `+${ev.delta}` : ev.delta === 0 ? "0" : ev.delta}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${src.cls}`}>
                        {src.label}
                      </span>
                      {ev.task_id && (
                        <button
                          onClick={() =>
                            setSelectedJobId((cur) => (cur === ev.task_id ? null : ev.task_id!))
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 font-mono text-indigo-300"
                        >
                          <Link2 className="h-2.5 w-2.5" /> Job #{ev.task_id.slice(-4)}
                        </button>
                      )}
                      <span className="text-slate-500">{formatTime(ev.created_at)}</span>
                    </div>
                    <div className="mt-1 text-slate-400">{ev.reason}</div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-800 bg-slate-950/95 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Agent</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Link</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {filteredEvents.map((ev) => {
                    const src = sourceBadge(classifySource(ev));
                    return (
                      <tr key={ev.id}>
                        <td className="py-2.5 pr-3 font-semibold text-white">{ev.agent_id}</td>
                        <td className="py-2.5 pr-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${src.cls}`}>
                            {src.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          {ev.task_id ? (
                            <button
                              onClick={() =>
                                setSelectedJobId((cur) => (cur === ev.task_id ? null : ev.task_id!))
                              }
                              title="Show all events from this same job"
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                                selectedJobId === ev.task_id
                                  ? "bg-indigo-500 text-white"
                                  : "bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25"
                              }`}
                            >
                              <Link2 className="h-2.5 w-2.5" /> #{ev.task_id.slice(-4)}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-blue-400">
                          {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          {ev.score_before} → {ev.score_after}{" "}
                          <span className={ev.delta < 0 ? "text-rose-400" : ev.delta > 0 ? "text-emerald-400" : "text-slate-400"}>
                            ({ev.delta > 0 ? `+${ev.delta}` : ev.delta})
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-[11px] text-slate-500">
                          {formatTime(ev.created_at)}
                        </td>
                        <td className="py-2.5 text-slate-400">{ev.reason}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Separate Shared 24/7 Scheduled Cron History (Read-Only) */}
      <div className="rounded-2xl border border-sky-500/30 bg-slate-900/70 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                24/7 Scheduled Cron History{" "}
                <span className="font-normal text-slate-400">
                  ({globalCron.total_runs} {globalCron.total_runs === 1 ? "run" : "runs"})
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Automated runs ({globalCron.schedule}) — never erased by Reset.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-300">
            Read-only · {globalCron.schedule}
          </span>
        </div>

        {!globalCron.tasks || globalCron.tasks.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No scheduled runs recorded yet.
          </p>
        ) : (
          <div className="max-h-[360px] space-y-2 overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/40 p-2.5 pr-2">
            {globalCron.tasks.map((ct) => {
              const isOpen = expandedCronTaskId === ct.id;
              const events = (globalCron.trust_events ?? []).filter((e) => e.task_id === ct.id);
              return (
                <div
                  key={ct.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 text-xs transition hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedCronTaskId(isOpen ? null : ct.id)}
                    className="flex w-full cursor-pointer flex-col gap-1.5 px-3 py-2.5 text-left sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{ct.topic_title}</span>
                        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          Cron
                        </span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold capitalize text-emerald-300">
                          {ct.status}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {ct.scout_id ?? "scout-alpha"} → {ct.analyst_id ?? "analyst-nova"} →{" "}
                        {ct.verifier_id ?? "verifier-prime"}
                        {ct.receipt_hash ? ` · Receipt #${ct.receipt_hash.slice(0, 8)}` : ""}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
                      <span>{formatTime(ct.created_at)}</span>
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-800 bg-slate-950/50 px-3 py-2.5">
                      {events.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No trust details recorded.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {events.map((ev) => (
                            <div
                              key={ev.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-medium text-slate-200">{ev.agent_id}</span>
                              <span className="font-mono text-slate-300">
                                {ev.score_before} → {ev.score_after}{" "}
                                <span
                                  className={
                                    ev.delta > 0
                                      ? "font-semibold text-emerald-400"
                                      : ev.delta < 0
                                      ? "font-semibold text-rose-400"
                                      : "text-slate-400"
                                  }
                                >
                                  ({ev.delta > 0 ? `+${ev.delta}` : ev.delta})
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Row 4: Tamper-Proof Activity Log */}
      <AuditPanel logs={auditLogs} initialIntegrity={auditIntegrity} />
    </div>
  );
}
