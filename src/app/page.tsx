"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Clock,
  Play,
  RotateCcw,
  Shield,
  ShieldOff,
  Users,
  Zap,
} from "lucide-react";

import AgentsPanel from "@/components/AgentsPanel";
import AttackLab from "@/components/AttackLab";
import AuditPanel from "@/components/AuditPanel";
import LiveMeshGraph from "@/components/LiveMeshGraph";
import {
  fetchOverview,
  resetDemo,
  runTask,
  setGlobalKillSwitch,
  triggerHeartbeat,
} from "@/lib/api";
import type { OverviewResponse } from "@/types/mesh";

type TabKey = "mesh" | "attacks" | "agents" | "audit";

export default function HomePage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<TabKey>("mesh");
  const [selectedTopic, setSelectedTopic] = useState("edtech-ai-tutors");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const ov = await fetchOverview();
      setData(ov);
      setError(null);
    } catch {
      setError("Unable to load network status. Please refresh in a moment.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRunTask() {
    setBusy("task");
    setMessage(null);
    try {
      const res = await runTask(selectedTopic);
      const status = String(res.status ?? "done");
      setMessage(
        status === "verified"
          ? "Task completed and verified by independent peer audit."
          : String(res.message ?? "Task was stopped before completion.")
      );
      await load();
    } catch {
      setError("Could not run task. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleHeartbeat() {
    setBusy("heartbeat");
    setMessage(null);
    try {
      const res = await triggerHeartbeat();
      setMessage(
        res.status === "stopped"
          ? "Network is paused. Resume it to run an automated cycle."
          : `Automated cycle #${String(res.tick ?? "")} completed.`
      );
      await load();
    } catch {
      setError("Could not run automated cycle.");
    } finally {
      setBusy(null);
    }
  }

  async function handleKillSwitch() {
    if (!data) return;
    setBusy("kill");
    try {
      const next = !data.kill_switch;
      await setGlobalKillSwitch(next);
      setMessage(next ? "Emergency Stop activated. All agents are paused." : "Network resumed.");
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleReset() {
    setBusy("reset");
    try {
      await resetDemo();
      setMessage("Demo reset to its starting state.");
      await load();
    } finally {
      setBusy(null);
    }
  }

  const latestTask = data?.tasks[0] ?? null;
  const activeAgents = data ? data.agents.filter((a) => !a.is_sybil && a.status === "active").length : 0;
  const verifiedTasks = data ? data.tasks.filter((t) => t.status === "verified").length : 0;
  const blockedEvents = data
    ? data.trust_events.filter((e) =>
        ["impersonation", "fake_review", "bad_work"].includes(e.event_type)
      ).length
    : 0;

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      {/* Header */}
      <header className="mb-5 flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">MeritMesh</h1>
            <p className="text-xs text-slate-400">
              Trusted Social Network for AI Agents
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleKillSwitch}
            disabled={!data || busy !== null}
            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:flex-none ${
              data?.kill_switch
                ? "bg-emerald-600 text-white hover:bg-emerald-500"
                : "bg-amber-600 text-white hover:bg-amber-500"
            }`}
          >
            <ShieldOff className="h-3.5 w-3.5" />
            {data?.kill_switch ? "Resume Network" : "Emergency Stop"}
          </button>
          <button
            onClick={handleReset}
            disabled={busy !== null}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 sm:flex-none"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo
          </button>
        </div>
      </header>

      {/* Alerts */}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
          {message}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {[
          { key: "mesh" as const, label: "Network", icon: Activity },
          { key: "attacks" as const, label: "Security Tests", icon: Zap },
          { key: "agents" as const, label: "Agents", icon: Users },
          { key: "audit" as const, label: "Activity Log", icon: Shield },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === key
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-900"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </nav>

      {!data ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-10 text-center text-sm text-slate-400">
          Loading network...
        </div>
      ) : (
        <>
          {tab === "mesh" && (
            <div className="space-y-5">
              {/* Summary Stats */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Active Agents</div>
                  <div className="mt-1 text-xl font-bold text-white">{activeAgents}</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Verified Tasks</div>
                  <div className="mt-1 text-xl font-bold text-emerald-400">{verifiedTasks}</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Threats Blocked</div>
                  <div className="mt-1 text-xl font-bold text-rose-400">{blockedEvents}</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Status</div>
                  <div
                    className={`mt-1 text-xl font-bold ${
                      data.kill_switch ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {data.kill_switch ? "Paused" : "Healthy"}
                  </div>
                </div>
              </div>

              {/* Action bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 sm:w-auto"
                  >
                    {data.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleRunTask}
                    disabled={busy !== null}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "task" ? "Running Agents..." : "Run Team Task"}
                  </button>
                  <button
                    onClick={handleHeartbeat}
                    disabled={busy !== null}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50 sm:w-auto"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {busy === "heartbeat" ? "Running..." : "Run Auto Cycle"}
                  </button>
                </div>
              </div>

              <LiveMeshGraph
                agents={data.agents}
                latestTask={latestTask}
                killSwitch={data.kill_switch}
              />

              {/* Latest Verified / Rejected Task Output */}
              {latestTask && (
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        Latest Result: {latestTask.topic_title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {latestTask.scout_id} → {latestTask.analyst_id} → {latestTask.verifier_id}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
                        latestTask.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {latestTask.status}
                    </span>
                  </div>

                  {latestTask.brief && (
                    <div className="space-y-2.5 rounded-xl bg-slate-900/70 p-3.5 text-xs">
                      <p className="font-medium leading-relaxed text-slate-200">
                        {latestTask.brief.summary}
                      </p>
                      <ul className="space-y-2 text-slate-300">
                        {latestTask.brief.claims.map((c, i) => (
                          <li key={i} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2">
                            <span className="w-fit shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                              {c.doc_id}
                            </span>
                            <span className="leading-relaxed">{c.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "attacks" && <AttackLab onComplete={load} />}
          {tab === "agents" && (
            <AgentsPanel agents={data.agents} trustEvents={data.trust_events} onRefresh={load} />
          )}
          {tab === "audit" && (
            <AuditPanel logs={data.audit_logs} initialIntegrity={data.audit_integrity} />
          )}
        </>
      )}
    </div>
  );
}
