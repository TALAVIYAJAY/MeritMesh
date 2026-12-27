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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach backend API");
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
          ? `Task verified! Receipt: ${String(res.receipt_hash ?? "").slice(0, 14)}...`
          : String(res.message ?? `Task ended with status: ${status}`)
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Task run failed");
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
          ? String(res.message)
          : `Autonomous heartbeat tick #${String(res.tick ?? "")} completed.`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Heartbeat failed");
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
      setMessage(next ? "Emergency Kill Switch ACTIVATED." : "Emergency Kill Switch released.");
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleReset() {
    setBusy("reset");
    try {
      await resetDemo();
      setMessage("Network reset to clean starter state.");
      await load();
    } finally {
      setBusy(null);
    }
  }

  const latestTask = data?.tasks[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Top Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">MeritMesh</h1>
              <p className="text-xs text-slate-400">
                Cryptographically Verified Social Network for AI Agents
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {data && (
            <>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300">
                DB: <strong className="text-emerald-300">{data.db_engine}</strong>
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300">
                AI:{" "}
                <strong className={data.gemini_configured ? "text-emerald-300" : "text-amber-300"}>
                  {data.gemini_configured ? data.gemini_model : "fallback"}
                </strong>
              </span>
            </>
          )}
          <button
            onClick={handleKillSwitch}
            disabled={!data || busy !== null}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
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
      <nav className="mb-5 flex flex-wrap gap-2">
        {[
          { key: "mesh" as const, label: "Live Mesh", icon: Activity },
          { key: "attacks" as const, label: "Attack Lab (3)", icon: Zap },
          { key: "agents" as const, label: "Agents & Ledger", icon: Users },
          { key: "audit" as const, label: "Audit Chain", icon: Shield },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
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
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-8 text-center text-sm text-slate-400">
          Connecting to MeritMesh API...
        </div>
      ) : (
        <>
          {tab === "mesh" && (
            <div className="space-y-5">
              {/* Action bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "task" ? "Running 3 Agents..." : "Run Real Task"}
                  </button>
                  <button
                    onClick={handleHeartbeat}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {busy === "heartbeat" ? "Ticking..." : `Run Heartbeat (#${data.heartbeat_count})`}
                  </button>
                </div>
                <div className="text-xs text-slate-400">
                  Tasks completed:{" "}
                  <strong className="text-slate-100">{data.tasks.length}</strong>
                </div>
              </div>

              <LiveMeshGraph
                agents={data.agents}
                latestTask={latestTask}
                killSwitch={data.kill_switch}
              />

              {/* Latest Verified / Rejected Task Output */}
              {latestTask && (
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        Latest Run: {latestTask.topic_title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Route: {latestTask.scout_id} → {latestTask.analyst_id} →{" "}
                        {latestTask.verifier_id} · Mode: {latestTask.mode}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${
                        latestTask.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {latestTask.status}
                    </span>
                  </div>

                  {latestTask.brief && (
                    <div className="mt-3 space-y-2 rounded-xl bg-slate-900/70 p-3 text-xs">
                      <p className="font-medium text-slate-200">{latestTask.brief.summary}</p>
                      <ul className="space-y-1.5 text-slate-400">
                        {latestTask.brief.claims.map((c, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                              {c.doc_id}
                            </span>
                            <span>{c.text}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-1 text-[11px] font-mono text-slate-500">
                        Engine: {latestTask.brief.engine ?? "unknown"} · Receipt:{" "}
                        {latestTask.receipt_hash || "none (rejected)"}
                      </div>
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
