"use client";

import AuditPanel from "@/components/AuditPanel";
import NetworkCharts from "@/components/NetworkCharts";
import type {
  AgentProfile,
  AuditIntegrity,
  AuditLog,
  TaskRecord,
  TrustEvent,
} from "@/types/mesh";

interface AnalyticsPanelProps {
  agents: AgentProfile[];
  tasks: TaskRecord[];
  trustEvents: TrustEvent[];
  auditLogs: AuditLog[];
  auditIntegrity: AuditIntegrity;
}

const EVENT_LABELS: Record<string, string> = {
  task_verified: "Task Verified",
  bad_work: "Bad Work Rejected",
  impersonation: "Impersonation Blocked",
  fake_review: "Fake Review Blocked",
};

export default function AnalyticsPanel({
  agents,
  tasks,
  trustEvents,
  auditLogs,
  auditIntegrity,
}: AnalyticsPanelProps) {
  const recentDeltas = [...trustEvents].reverse().slice(-14);

  return (
    <div className="space-y-5">
      {/* Row 1: Trust Scores Bar Chart + Activity Breakdown Donut */}
      <NetworkCharts agents={agents} tasks={tasks} trustEvents={trustEvents} />

      {/* Row 2: Trust Score Trend Line Graph + Scrollable History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-white">Trust Score Trend &amp; History</h3>
          <p className="text-xs text-slate-400">
            Every trust increase or penalty is plotted below with a clear plain-English reason.
          </p>
        </div>

        {/* Smooth SVG Trust Score Line Graph */}
        {recentDeltas.length > 0 && (() => {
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

        {/* Compact Scrollable Trust Score History */}
        {trustEvents.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            No trust updates yet. Run a task on <strong>Network</strong> or a test on{" "}
            <strong>Security Tests</strong> to populate charts.
          </p>
        ) : (
          <div className="max-h-[260px] overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/40 p-2 sm:p-3">
            <div className="space-y-2 md:hidden">
              {trustEvents.map((ev) => (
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
                      {ev.delta > 0 ? `+${ev.delta}` : ev.delta === 0 ? "0 Blocked" : ev.delta}
                    </span>
                  </div>
                  <div className="mt-1 text-blue-400">
                    {EVENT_LABELS[ev.event_type] ?? ev.event_type} · {ev.score_before} →{" "}
                    {ev.score_after}
                  </div>
                  <div className="mt-0.5 text-slate-400">{ev.reason}</div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-800 bg-slate-950/95 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Agent</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {trustEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-semibold text-white">{ev.agent_id}</td>
                      <td className="py-2.5 pr-3 text-blue-400">
                        {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                      </td>
                      <td className="py-2.5 pr-3">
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
                      </td>
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-slate-200">
                        {ev.score_before} → {ev.score_after}
                      </td>
                      <td className="py-2.5 text-slate-400">{ev.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Tamper-Proof Activity Log */}
      <AuditPanel logs={auditLogs} initialIntegrity={auditIntegrity} />
    </div>
  );
}
