"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Compass,
  Play,
  RotateCcw,
  Shield,
  ShieldOff,
  Users,
  XCircle,
  Zap,
} from "lucide-react";

import AgentsPanel from "@/components/AgentsPanel";
import AnalyticsPanel from "@/components/AnalyticsPanel";
import AttackLab from "@/components/AttackLab";
import NetworkPipeline, {
  type ChatMessage,
  type LiveLogEntry,
  type StepState,
} from "@/components/NetworkPipeline";
import { ProductTour, type TourStep } from "@/components/ProductTour";
import {
  fetchOverview,
  resetDemo,
  runTask,
  setGlobalKillSwitch,
} from "@/lib/api";
import type { OverviewResponse } from "@/types/mesh";

type TabKey = "mesh" | "attacks" | "agents" | "audit";

const HASH_TO_TAB: Record<string, TabKey> = {
  "#network": "mesh",
  "#security-tests": "attacks",
  "#agents": "agents",
  "#analytics": "audit",
};

const TAB_TO_HASH: Record<TabKey, string> = {
  mesh: "#network",
  attacks: "#security-tests",
  agents: "#agents",
  audit: "#analytics",
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

const TOUR_STEPS: TourStep[] = [
  {
    target: "action-bar",
    title: "1. Pick a topic & Run Task",
    description:
      "Choose any topic and click Run Task to watch 3 AI agents collaborate step by step in your own private sandbox (no login required).",
  },
  {
    target: "pipeline",
    title: "2. Three clear agent steps",
    description:
      "Scout gathers facts, the highest-trust available writer creates a summary, and Verifier double-checks every claim before awarding +4 trust.",
  },
  {
    target: "live-logs",
    title: "3. Real-time Live Logs",
    description:
      "Follow every decision as it happens in plain English — including which writer was auto-picked and why.",
  },
  {
    target: "global-cron",
    title: "4. 24/7 Scheduled Runs",
    description:
      "Runs automatically every 1 hour in a shared read-only log.",
  },
  {
    target: "tabs",
    title: "5. Explore the rest of MeritMesh",
    description:
      "Try Security Tests to launch all 3 attacks, Agents to pause Nova and see auto-fallback, and Analytics for charts, trust history & tamper-proof logs.",
  },
];

export default function HomePage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [tab, setTab] = useState<TabKey>("mesh");
  const [selectedTopic, setSelectedTopic] = useState("edtech-ai-tutors");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  // Live Network page state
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

  useEffect(() => {
    const syncFromHash = () => {
      const next = HASH_TO_TAB[window.location.hash];
      if (next) setTab(next);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const selectTab = useCallback((next: TabKey) => {
    setTab(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", TAB_TO_HASH[next]);
    }
  }, []);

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

  async function handleRunTask() {
    if (!data) return;
    setBusy("task");
    setError(null);
    const topicObj = data.topics.find((t) => t.id === selectedTopic);
    const topicLabel = topicObj?.title ?? "Selected Topic";

    try {
      setRewardFlash(false);
      setChatMessages([]);
      setStepStates(["working", "idle", "idle"]);

      pushLog("You", `Started task on “${topicLabel}”.`, "info");
      pushChat(
        "Scout-Alpha",
        "Fact Gatherer",
        `Looking up verified source documents for “${topicLabel}”...`,
        "scout"
      );
      pushLog("Scout-Alpha", "Gathering 3 verified source documents.", "info");

      const apiPromise = runTask(selectedTopic);
      await wait(700);

      const res = await apiPromise;
      if (res.status === "stopped") {
        const isGlobalStop = res.reason_code === "kill_switch";
        const msg = String(
          res.message ??
            (isGlobalStop
              ? "Emergency Stop is active. Click Resume in the top-right header to continue."
              : "A required agent is paused. Open the Agents tab and click Resume Agent to continue.")
        );
        const missingList = Array.isArray(res.missing_agents)
          ? (res.missing_agents as string[])
          : [];
        const newSteps: [StepState, StepState, StepState] = [
          missingList.some((m) => m.includes("Scout")) ? "error" : "idle",
          missingList.some((m) => m.includes("Writer")) ? "error" : "idle",
          missingList.some((m) => m.includes("Verifier")) ? "error" : "idle",
        ];
        setStepStates(newSteps);
        setChatMessages([
          {
            id: `${Date.now()}-stopped`,
            sender: isGlobalStop ? "Emergency Stop" : "Agent Paused",
            role: "Action Required",
            text: msg,
            tone: "error",
          },
        ]);
        pushLog(
          isGlobalStop ? "Emergency Stop" : "Agent Paused",
          msg,
          "warn"
        );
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

      setStepStates(["done", "done", "working"]);
      pushChat(
        analystName,
        "Summary Writer",
        "Finished writing a 3-point summary citing the exact sources. Sending to Verifier-Prime to double-check.",
        "analyst"
      );
      pushLog(analystName, "Drafted summary and sent it for fact-checking.", "info");
      await wait(850);

      await load();
      if (res.status === "verified") {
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
    } catch {
      setStepStates(["idle", "idle", "idle"]);
      pushLog("System", "Could not complete task. Please try again.", "error");
      setError("Could not run task. Please try again.");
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
      pushLog("System", "Your sandbox was reset. Shared 24/7 cron log is untouched.", "info");
      await load();
    } finally {
      setBusy(null);
    }
  }

  const latestTask = data?.tasks[0] ?? null;
  const cron = data?.global_cron;

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
      <ProductTour
        open={tourOpen}
        steps={TOUR_STEPS}
        onStepChange={() => {
          if (tab !== "mesh") selectTab("mesh");
        }}
        onClose={() => setTourOpen(false)}
      />

      {/* Header */}
      <header className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <button
          type="button"
          onClick={() => selectTab("mesh")}
          className="flex cursor-pointer items-center gap-3 text-left transition hover:opacity-90"
          title="Go to Network home"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
              MeritMesh
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Trusted Social Network for AI Agents
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                data.kill_switch
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  data.kill_switch ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              {data.kill_switch ? "Paused" : "Running"}
            </span>
          )}
          <button
            onClick={() => {
              selectTab("mesh");
              setTourOpen(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20"
          >
            <Compass className="h-3.5 w-3.5" /> Tour
          </button>
          <button
            onClick={handleKillSwitch}
            disabled={!data || busy !== null}
            title="Instantly pauses or resumes all agents in your sandbox"
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition ${
              data?.kill_switch
                ? "bg-emerald-600 hover:bg-emerald-500"
                : "bg-amber-600 hover:bg-amber-500"
            }`}
          >
            <ShieldOff className="h-3.5 w-3.5" />
            {data?.kill_switch ? "Resume" : "Emergency Stop"}
          </button>
          <button
            onClick={handleReset}
            disabled={busy !== null}
            title="Resets only your sandbox (shared cron log stays safe)"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav data-tour="tabs" className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {[
          { key: "mesh" as const, label: "Network", icon: Activity },
          { key: "attacks" as const, label: "Security Tests", icon: Zap },
          { key: "agents" as const, label: "Agents", icon: Users },
          { key: "audit" as const, label: "Analytics", icon: BarChart3 },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => selectTab(key)}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === key
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </nav>

      {!data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          Loading network...
        </div>
      ) : (
        <>
          {tab === "mesh" && (
            <div className="space-y-5">
              {/* Single clear Primary Action Bar */}
              <div
                data-tour="action-bar"
                className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <select
                    value={selectedTopic}
                    onChange={(e) => setSelectedTopic(e.target.value)}
                    disabled={busy !== null}
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 sm:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:opacity-50 sm:w-auto"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy === "task" ? "Agents Working..." : "Run Task"}
                  </button>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Jobs completed:{" "}
                  <strong className="text-slate-900 dark:text-white">{data.tasks.length}</strong>
                </span>
              </div>

              {/* 3-Card Pipeline + Conversation + Live Logs */}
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
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Latest Result: {latestTask.topic_title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Verified by <strong>{latestTask.verifier_id}</strong>
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                        latestTask.status === "verified"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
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
                  <p className="mb-3 text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                    {latestTask.brief.summary}
                  </p>
                  <ul className="space-y-2 text-xs">
                    {latestTask.brief.claims.map((c, i) => {
                      const check = latestTask.verdict?.checks?.find((ch) => ch.claim_index === i);
                      const ok = check ? check.passed : latestTask.status === "verified";
                      return (
                        <li
                          key={i}
                          className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <span className="leading-relaxed text-slate-700 dark:text-slate-300">
                            {c.text}
                          </span>
                          <span
                            className={`inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              ok
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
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

              {/* Read-only 24/7 Global Scheduled Runs (never reset by user Reset!) */}
              {cron && (
                <div
                  data-tour="global-cron"
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                          24/7 Autonomous Schedule
                        </h3>
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Read-only · {cron.schedule}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {cron.latest_task
                          ? `Last run: “${cron.latest_task.topic_title}” (${cron.latest_task.status}) · ${cron.total_runs} runs`
                          : "Runs automatically every 1 hour."}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Shared Log
                  </span>
                </div>
              )}
            </div>
          )}

          {tab === "attacks" && <AttackLab onComplete={load} />}
          {tab === "agents" && (
            <AgentsPanel agents={data.agents} onRefresh={load} />
          )}
          {tab === "audit" && (
            <AnalyticsPanel
              agents={data.agents}
              tasks={data.tasks}
              trustEvents={data.trust_events}
              auditLogs={data.audit_logs}
              auditIntegrity={data.audit_integrity}
              globalCron={data.global_cron}
            />
          )}
        </>
      )}
    </div>
  );
}
