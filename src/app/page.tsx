"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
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
import NetworkCharts from "@/components/NetworkCharts";
import NetworkPipeline, {
  type ChatMessage,
  type LiveLogEntry,
  type StepState,
} from "@/components/NetworkPipeline";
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

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export default function HomePage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<TabKey>("mesh");
  const [selectedTopic, setSelectedTopic] = useState("edtech-ai-tutors");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Live Network page state (Option A + B + Live Logs)
  const [stepStates, setStepStates] = useState<[StepState, StepState, StepState]>([
    "idle",
    "idle",
    "idle",
  ]);
  const [pickedAnalystId, setPickedAnalystId] = useState("analyst-nova");
  const [rewardFlash, setRewardFlash] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [liveLogs, setLiveLogs] = useState<LiveLogEntry[]>([]);

  const pushLog = useCallback(
    (actor: string, text: string, tone: LiveLogEntry["tone"] = "info") => {
      setLiveLogs((prev) => [
        ...prev.slice(-39),
        { id: `${Date.now()}-${Math.random()}`, time: nowTime(), actor, text, tone },
      ]);
    },
    []
  );

  const pushChat = useCallback(
    (sender: string, role: string, text: string, tone: ChatMessage["tone"]) => {
      setChatMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, sender, role, text, tone },
      ]);
    },
    []
  );

  const load = useCallback(async () => {
    try {
      const ov = await fetchOverview();
      setData(ov);
      setError(null);
      if (ov.tasks[0]?.analyst_id) {
        setPickedAnalystId(ov.tasks[0].analyst_id);
      }
    } catch {
      setError("Unable to load network status. Please refresh in a moment.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function executeWithLiveStory(
    topicLabel: string,
    isAutoCycle: boolean,
    runner: () => Promise<Record<string, unknown>>
  ) {
    setRewardFlash(false);
    setChatMessages([]);
    setStepStates(["working", "idle", "idle"]);

    if (isAutoCycle) {
      pushLog("Auto Cycle", `Scheduled job started for “${topicLabel}”.`, "info");
    } else {
      pushLog("You", `Started team task on “${topicLabel}”.`, "info");
    }

    pushChat(
      "Scout-Alpha",
      "Fact Gatherer",
      `Looking up verified source documents for “${topicLabel}”...`,
      "scout"
    );
    pushLog("Scout-Alpha", "Gathering 3 verified source documents.", "info");

    const apiPromise = runner();
    await wait(700);

    const res = await apiPromise;
    if (res.status === "stopped") {
      setStepStates(["idle", "idle", "idle"]);
      const msg = String(res.message ?? "Emergency Stop is active. Resume the network first.");
      pushChat("Network", "System", msg, "error");
      pushLog("Emergency Stop", "Job paused because the network is stopped.", "warn");
      await load();
      return;
    }

    const discovery = res.discovery as
      | { analyst?: { id?: string; name?: string; trust?: number } }
      | undefined;
    const analystId = discovery?.analyst?.id ?? "analyst-nova";
    const analystName = discovery?.analyst?.name ?? "Analyst-Nova";
    const analystTrust = discovery?.analyst?.trust;
    setPickedAnalystId(analystId);

    // Step 1 done -> Step 2 working
    setStepStates(["done", "working", "idle"]);
    pushLog("Scout-Alpha", "Found 3 verified facts and locked their fingerprints.", "success");
    pushLog(
      "Network",
      analystTrust
        ? `Auto-picked ${analystName} (highest trust: ${analystTrust.toFixed(0)}/100).`
        : `Auto-picked ${analystName}.`,
      "info"
    );
    pushChat(
      "Network",
      "Auto-Discovery",
      analystTrust
        ? `Picked ${analystName} automatically because they have the highest trust score (${analystTrust.toFixed(0)}/100) among available writers.`
        : `Picked ${analystName} automatically from available writers.`,
      "system"
    );
    await wait(800);

    // Step 2 done -> Step 3 working
    setStepStates(["done", "done", "working"]);
    pushChat(
      analystName,
      "Summary Writer",
      "Finished writing a 3-point summary citing the exact sources. Sending to Verifier-Prime to double-check.",
      "analyst"
    );
    pushLog(analystName, "Drafted summary and sent it for fact-checking.", "info");
    await wait(850);

    // Step 3 done!
    await load();
    const verified = res.status === "verified";
    if (verified) {
      setStepStates(["done", "done", "done"]);
      setRewardFlash(true);
      pushChat(
        "Verifier-Prime",
        "Fact Checker",
        "Checked every claim against the original sources — all 3 match! Approved. Everyone earned +4 trust.",
        "verifier"
      );
      pushLog("Verifier-Prime", "Approved (3/3 facts matched). All 3 agents got +4 trust.", "success");
      await wait(1900);
      setRewardFlash(false);
    } else {
      setStepStates(["done", "done", "error"]);
      pushChat(
        "Verifier-Prime",
        "Fact Checker",
        "Found errors in the draft and rejected it. Trust score adjusted.",
        "error"
      );
      pushLog("Verifier-Prime", "Rejected draft due to mismatched facts.", "error");
    }
  }

  async function handleRunTask() {
    if (!data) return;
    setBusy("task");
    setError(null);
    const topicObj = data.topics.find((t) => t.id === selectedTopic);
    try {
      await executeWithLiveStory(topicObj?.title ?? "Selected Topic", false, () =>
        runTask(selectedTopic)
      );
    } catch {
      setStepStates(["idle", "idle", "idle"]);
      pushLog("System", "Could not complete task. Please try again.", "error");
      setError("Could not run task. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleHeartbeat() {
    if (!data) return;
    setBusy("heartbeat");
    setError(null);
    try {
      const nextTopic = data.topics[data.heartbeat_count % data.topics.length];
      await executeWithLiveStory(nextTopic?.title ?? "Next Topic", true, async () => {
        const res = await triggerHeartbeat();
        if (res.status === "stopped") return res;
        return (res.result ?? {}) as Record<string, unknown>;
      });
    } catch {
      setStepStates(["idle", "idle", "idle"]);
      pushLog("System", "Could not run auto cycle.", "error");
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
      setStepStates(["idle", "idle", "idle"]);
      pushLog(
        "Emergency Stop",
        next ? "All agents paused by you." : "Network resumed — agents are ready.",
        next ? "warn" : "success"
      );
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleReset() {
    setBusy("reset");
    try {
      await resetDemo();
      setStepStates(["idle", "idle", "idle"]);
      setChatMessages([]);
      setLiveLogs([]);
      setRewardFlash(false);
      pushLog("System", "Demo reset to clean starter state.", "info");
      await load();
    } finally {
      setBusy(null);
    }
  }

  const latestTask = data?.tasks[0] ?? null;

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
      {/* Header */}
      <header className="mb-5 flex flex-col gap-3 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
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
          {data && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                data.kill_switch
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-emerald-500/15 text-emerald-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  data.kill_switch ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              {data.kill_switch ? "Paused" : "Running"}
            </span>
          )}
          <button
            onClick={handleKillSwitch}
            disabled={!data || busy !== null}
            title="Instantly pauses or resumes all agents"
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              data?.kill_switch
                ? "bg-emerald-600 text-white hover:bg-emerald-500"
                : "bg-amber-600 text-white hover:bg-amber-500"
            }`}
          >
            <ShieldOff className="h-3.5 w-3.5" />
            {data?.kill_switch ? "Resume" : "Emergency Stop"}
          </button>
          <button
            onClick={handleReset}
            disabled={busy !== null}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {error}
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
              {/* Simple single-row Action Bar */}
              <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-800/80 bg-slate-950/75 p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    disabled={busy !== null}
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
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "task" ? "Running..." : "Run Team Task"}
                  </button>
                  <button
                    onClick={handleHeartbeat}
                    disabled={busy !== null}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50 sm:w-auto"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {busy === "heartbeat" ? "Running..." : "Run Auto Cycle"}
                  </button>
                </div>
                <span className="text-[11px] text-slate-400">
                  Jobs done: <strong className="text-slate-100">{data.tasks.length}</strong>
                </span>
              </div>

              {/* Option A + B + Right-side Live Logs */}
              <NetworkPipeline
                agents={data.agents}
                pickedAnalystId={pickedAnalystId}
                killSwitch={data.kill_switch}
                stepStates={stepStates}
                rewardFlash={rewardFlash}
                chatMessages={chatMessages}
                liveLogs={liveLogs}
                onClearLogs={() => setLiveLogs([])}
              />

              {/* Latest Verified Output */}
              {latestTask && latestTask.brief && (
                <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        Latest Written Result: {latestTask.topic_title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Checked by <strong>{latestTask.verifier_id}</strong>
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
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
                  <p className="mb-3 text-xs font-medium leading-relaxed text-slate-200">
                    {latestTask.brief.summary}
                  </p>
                  <ul className="space-y-2 text-xs">
                    {latestTask.brief.claims.map((c, i) => {
                      const check = latestTask.verdict?.checks?.find((ch) => ch.claim_index === i);
                      const ok = check ? check.passed : latestTask.status === "verified";
                      return (
                        <li
                          key={i}
                          className="flex flex-col gap-1.5 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <span className="leading-relaxed text-slate-300">{c.text}</span>
                          <span
                            className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              ok
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {ok ? "✓ Verified Fact" : "✗ Fake Fact"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Simple Charts underneath */}
              <NetworkCharts
                agents={data.agents}
                tasks={data.tasks}
                trustEvents={data.trust_events}
              />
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
