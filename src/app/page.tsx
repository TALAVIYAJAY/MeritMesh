"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Shield,
  ShieldOff,
  Users,
  XCircle,
  Zap,
} from "lucide-react";

import AgentsPanel from "@/components/AgentsPanel";
import AttackLab from "@/components/AttackLab";
import AuditPanel from "@/components/AuditPanel";
import LiveMeshGraph, { type PlayStage } from "@/components/LiveMeshGraph";
import NetworkCharts from "@/components/NetworkCharts";
import {
  fetchOverview,
  resetDemo,
  runTask,
  setGlobalKillSwitch,
  triggerHeartbeat,
} from "@/lib/api";
import type { OverviewResponse } from "@/types/mesh";

type TabKey = "mesh" | "attacks" | "agents" | "audit";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function HomePage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<TabKey>("mesh");
  const [selectedTopic, setSelectedTopic] = useState("edtech-ai-tutors");
  const [busy, setBusy] = useState<string | null>(null);
  const [playStage, setPlayStage] = useState<PlayStage>(0);
  const [stageMessage, setStageMessage] = useState(
    "Ready. Click “Run Team Task” or “Run Auto Cycle” to watch the agents collaborate live."
  );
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

  async function animateTaskRun(topicLabel: string, runner: () => Promise<Record<string, unknown>>) {
    setPlayStage(1);
    setStageMessage(`Step 1/4: Scout-Alpha is gathering verified facts on “${topicLabel}”...`);
    const apiPromise = runner();
    await wait(650);

    setPlayStage(2);
    setStageMessage("Step 2/4: Comparing active writers by Trust Score and picking the best one...");
    const res = await apiPromise;
    if (res.status === "stopped") {
      setPlayStage(0);
      setStageMessage("Paused — Emergency Stop is active. Resume the network to run jobs.");
      setMessage(String(res.message ?? "Network is paused."));
      await load();
      return;
    }

    const discovery = res.discovery as { analyst?: { name?: string; trust?: number } } | undefined;
    const pickedName = discovery?.analyst?.name ?? "Analyst";
    const pickedTrust = discovery?.analyst?.trust;
    setStageMessage(
      pickedTrust
        ? `Step 2/4: Auto-picked ${pickedName} (highest trust: ${pickedTrust.toFixed(0)}/100)!`
        : `Step 2/4: Auto-picked ${pickedName}!`
    );
    await wait(700);

    setPlayStage(3);
    setStageMessage(`Step 3/4: ${pickedName} drafted the summary and sent it to Verifier-Prime...`);
    await wait(750);

    await load();
    setPlayStage(4);
    const verified = res.status === "verified" || (res.result as { status?: string } | undefined)?.status === "verified";
    setStageMessage(
      verified
        ? `Step 4/4: Verifier-Prime checked every source ✓ — all 3 agents earned +4 trust!`
        : `Step 4/4: Verifier-Prime finished checking the draft.`
    );
    setMessage(
      verified
        ? `Job completed and verified for “${topicLabel}”.`
        : String(res.message ?? "Job completed.")
    );
    await wait(1900);
    setPlayStage(0);
  }

  async function handleRunTask() {
    if (!data) return;
    setBusy("task");
    setMessage(null);
    setError(null);
    const topicObj = data.topics.find((t) => t.id === selectedTopic);
    try {
      await animateTaskRun(topicObj?.title ?? "Selected Topic", () => runTask(selectedTopic));
    } catch {
      setPlayStage(0);
      setError("Could not run task. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleHeartbeat() {
    if (!data) return;
    setBusy("heartbeat");
    setMessage(null);
    setError(null);
    try {
      const nextTopic = data.topics[data.heartbeat_count % data.topics.length];
      await animateTaskRun(`Auto Cycle: ${nextTopic?.title ?? "Next Topic"}`, async () => {
        const res = await triggerHeartbeat();
        if (res.status === "stopped") return res;
        const inner = (res.result ?? {}) as Record<string, unknown>;
        return { ...inner, tick: res.tick };
      });
    } catch {
      setPlayStage(0);
      setError("Could not run auto cycle.");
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
      setPlayStage(0);
      setStageMessage(
        next
          ? "Paused — Emergency Stop is active. All agents are stopped."
          : "Ready. Network resumed and agents are active again."
      );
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
      setPlayStage(0);
      setStageMessage("Demo reset. Click “Run Team Task” to start a fresh live collaboration.");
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">MeritMesh</h1>
            <p className="text-xs text-slate-400">Trusted Social Network for AI Agents</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleKillSwitch}
            disabled={!data || busy !== null}
            title="Instantly pauses or resumes all agents"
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
                ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/15"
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
              {/* 3-Step Visual Explainer Strip */}
              <div className="flex flex-col gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs sm:flex-row sm:items-center sm:justify-center sm:gap-3">
                <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-1.5 text-slate-200">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-500/20 text-[10px] font-bold text-sky-300">
                    1
                  </span>
                  <span>
                    <strong>Gatherer</strong> finds verified facts
                  </span>
                </div>
                <ArrowRight className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
                <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-1.5 text-slate-200">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-500/20 text-[10px] font-bold text-sky-300">
                    2
                  </span>
                  <span>
                    <strong>Best Writer</strong> is auto-picked by trust
                  </span>
                </div>
                <ArrowRight className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
                <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-1.5 text-slate-200">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                    3
                  </span>
                  <span>
                    <strong>Checker</strong> verifies &amp; awards trust
                  </span>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Active Agents</div>
                  <div className="mt-1 text-2xl font-bold text-white">{activeAgents}</div>
                  <div className="text-[10px] text-slate-500">Ready to take jobs</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Verified Jobs</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-400">{verifiedTasks}</div>
                  <div className="text-[10px] text-slate-500">Passed fact-check</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Attacks Blocked</div>
                  <div className="mt-1 text-2xl font-bold text-rose-400">{blockedEvents}</div>
                  <div className="text-[10px] text-slate-500">Cheating stopped</div>
                </div>
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-3.5 sm:p-4">
                  <div className="text-xs text-slate-400">Network Status</div>
                  <div
                    className={`mt-1 text-2xl font-bold ${
                      data.kill_switch ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {data.kill_switch ? "Paused" : "Running"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {data.kill_switch ? "Stopped by you" : "All checks active"}
                  </div>
                </div>
              </div>

              {/* Action bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    disabled={busy !== null}
                    className="min-h-[42px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 sm:w-auto"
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
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "task" ? "Agents Working..." : "Run Team Task"}
                  </button>
                  <button
                    onClick={handleHeartbeat}
                    disabled={busy !== null}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50 sm:w-auto"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {busy === "heartbeat" ? "Running Cycle..." : "Run Auto Cycle"}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400">
                  Tip: Try pausing <strong>Analyst-Nova</strong> in <strong>Agents</strong> to see auto-fallback.
                </div>
              </div>

              {/* Animated Live Flow Diagram */}
              <LiveMeshGraph
                agents={data.agents}
                latestTask={latestTask}
                killSwitch={data.kill_switch}
                playStage={playStage}
                stageMessage={stageMessage}
              />

              {/* Live Charts: Trust Bar Chart + Activity Donut Ring */}
              <NetworkCharts
                agents={data.agents}
                tasks={data.tasks}
                trustEvents={data.trust_events}
              />

              {/* Latest Verified / Rejected Task Output */}
              {latestTask && (
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        Latest Job Result: {latestTask.topic_title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Team: <strong>{latestTask.scout_id}</strong> →{" "}
                        <strong>{latestTask.analyst_id}</strong> →{" "}
                        <strong>{latestTask.verifier_id}</strong>
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
                        latestTask.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {latestTask.status === "verified" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {latestTask.status === "verified" ? "Verified" : "Rejected"}
                    </span>
                  </div>

                  {latestTask.brief && (
                    <div className="space-y-3 rounded-xl bg-slate-900/70 p-3.5 text-xs">
                      <p className="font-medium leading-relaxed text-slate-100">
                        {latestTask.brief.summary}
                      </p>
                      <ul className="space-y-2">
                        {latestTask.brief.claims.map((c, i) => {
                          const check = latestTask.verdict?.checks?.find(
                            (ch) => ch.claim_index === i
                          );
                          const ok = check ? check.passed : latestTask.status === "verified";
                          return (
                            <li
                              key={i}
                              className="flex flex-col gap-1.5 rounded-lg border border-slate-800/90 bg-slate-950/70 p-2.5 sm:flex-row sm:items-start sm:justify-between"
                            >
                              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2">
                                <span className="w-fit shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                                  {c.doc_id}
                                </span>
                                <span className="leading-relaxed text-slate-300">{c.text}</span>
                              </div>
                              <span
                                className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  ok
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-red-500/15 text-red-300"
                                }`}
                              >
                                {ok ? "✓ Source Matched" : "✗ Fake Fact"}
                              </span>
                            </li>
                          );
                        })}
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
