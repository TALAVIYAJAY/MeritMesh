"use client";

import type { AgentProfile, TaskRecord } from "@/types/mesh";

export type PlayStage = 0 | 1 | 2 | 3 | 4;

interface LiveMeshGraphProps {
  agents: AgentProfile[];
  latestTask: TaskRecord | null;
  killSwitch: boolean;
  playStage: PlayStage;
  stageMessage: string;
}

const NODE_META: Record<
  string,
  { x: number; y: number; friendlyRole: string; glyph: string }
> = {
  "scout-alpha": { x: 135, y: 155, friendlyRole: "Fact Gatherer", glyph: "🔎" },
  "analyst-nova": { x: 410, y: 78, friendlyRole: "Summary Writer", glyph: "✍️" },
  "analyst-backup": { x: 410, y: 215, friendlyRole: "Backup Writer", glyph: "📝" },
  "verifier-prime": { x: 685, y: 155, friendlyRole: "Fact Checker", glyph: "🛡️" },
  "rogue-draft": { x: 410, y: 326, friendlyRole: "Untrusted Test Agent", glyph: "⚠️" },
};

function curvePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

function statusMeta(agent: AgentProfile, killSwitch: boolean) {
  if (killSwitch || agent.status === "killed")
    return { color: "#f59e0b", label: "Paused" };
  if (agent.is_sybil || agent.status === "suspended")
    return { color: "#ef4444", label: "Suspended" };
  if (agent.id === "rogue-draft")
    return { color: "#f97316", label: "Untrusted" };
  return { color: "#10b981", label: "Active" };
}

export default function LiveMeshGraph({
  agents,
  latestTask,
  killSwitch,
  playStage,
  stageMessage,
}: LiveMeshGraphProps) {
  const coreAgents = agents.filter((a) => NODE_META[a.id]);
  const sybilCount = agents.filter((a) => a.is_sybil).length;

  const activeScout = latestTask?.scout_id ?? "scout-alpha";
  const activeAnalyst = latestTask?.analyst_id ?? "analyst-nova";
  const activeVerifier = latestTask?.verifier_id ?? "verifier-prime";
  const rejected = latestTask?.status === "rejected";

  const pScout = NODE_META[activeScout] ?? NODE_META["scout-alpha"];
  const pAnalyst = NODE_META[activeAnalyst] ?? NODE_META["analyst-nova"];
  const pVerifier = NODE_META[activeVerifier] ?? NODE_META["verifier-prime"];

  const edge1 = curvePath(pScout.x + 88, pScout.y, pAnalyst.x - 88, pAnalyst.y);
  const edge2 = curvePath(pAnalyst.x + 88, pAnalyst.y, pVerifier.x - 88, pVerifier.y);

  const stage1Active = playStage === 1;
  const stage2Active = playStage === 2;
  const stage3Active = playStage === 3;
  const stage4Active = playStage === 4;

  const isHighlighted = (id: string) => {
    if (stage1Active && id === activeScout) return "#38bdf8";
    if (stage2Active && id === activeAnalyst) return "#38bdf8";
    if (stage3Active && (id === activeAnalyst || id === activeVerifier)) return "#38bdf8";
    if (stage4Active && (id === activeScout || id === activeAnalyst || id === activeVerifier))
      return rejected && id === activeAnalyst ? "#ef4444" : "#10b981";
    return null;
  };

  const progressPct = playStage === 0 ? 0 : playStage * 25;

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-950/75 p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
            Live Agent Flow
          </h2>
          <p className="text-xs text-slate-400">
            Watch how a job moves from Gatherer → Auto-Picked Writer → Fact Checker.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Working
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Paused
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Blocked
          </span>
        </div>
      </div>

      {/* Scroll-safe animated SVG canvas */}
      <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-900/50 p-1.5 sm:p-2">
        <svg viewBox="0 0 820 390" className="h-auto w-full min-w-[600px]">
          <defs>
            <filter id="glowBlue" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="glowGreen" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle static guide curves */}
          <path d={curvePath(223, 155, 322, 78)} fill="none" stroke="#1e293b" strokeWidth="2" />
          <path d={curvePath(223, 155, 322, 215)} fill="none" stroke="#1e293b" strokeWidth="2" />
          <path d={curvePath(498, 78, 597, 155)} fill="none" stroke="#1e293b" strokeWidth="2" />
          <path d={curvePath(498, 215, 597, 155)} fill="none" stroke="#1e293b" strokeWidth="2" />
          <path
            d={curvePath(498, 326, 597, 155)}
            fill="none"
            stroke="#334155"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Active animated flow paths */}
          {!killSwitch && (
            <>
              <path
                d={edge1}
                fill="none"
                stroke={stage1Active || stage2Active ? "#38bdf8" : rejected ? "#ef4444" : "#10b981"}
                strokeWidth={stage1Active || stage2Active ? "3.5" : "2.5"}
                className="mesh-flow"
              />
              <path
                d={edge2}
                fill="none"
                stroke={stage3Active ? "#38bdf8" : rejected ? "#ef4444" : "#10b981"}
                strokeWidth={stage3Active ? "3.5" : "2.5"}
                className="mesh-flow"
              />
            </>
          )}

          {/* Moving glowing packet orb: Scout -> Analyst */}
          {!killSwitch && (stage1Active || stage2Active) && (
            <g filter="url(#glowBlue)">
              <circle r="7" fill="#38bdf8">
                <animateMotion dur="0.9s" repeatCount="indefinite" path={edge1} />
              </circle>
              <circle r="3" fill="#e0f2fe">
                <animateMotion dur="0.9s" repeatCount="indefinite" path={edge1} />
              </circle>
            </g>
          )}

          {/* Moving glowing packet orb: Analyst -> Verifier */}
          {!killSwitch && stage3Active && (
            <g filter="url(#glowBlue)">
              <circle r="7" fill="#38bdf8">
                <animateMotion dur="0.9s" repeatCount="indefinite" path={edge2} />
              </circle>
              <circle r="3" fill="#e0f2fe">
                <animateMotion dur="0.9s" repeatCount="indefinite" path={edge2} />
              </circle>
            </g>
          )}

          {/* Subtle idle ambient orb when task exists */}
          {!killSwitch && playStage === 0 && latestTask && !rejected && (
            <circle r="4.5" fill="#10b981" opacity="0.85">
              <animateMotion dur="3.4s" repeatCount="indefinite" path={`${edge1} ${edge2}`} />
            </circle>
          )}

          {/* Sybil ring visual badge if fake review attack ran */}
          {sybilCount > 0 && (
            <g>
              <path
                d="M 218 326 L 322 326"
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <rect
                x="44"
                y="296"
                width="174"
                height="60"
                rx="12"
                fill="#450a0a"
                stroke="#ef4444"
                strokeWidth="1.5"
              />
              <text x="131" y="321" textAnchor="middle" fill="#fecaca" fontSize="11.5" fontWeight="700">
                🚫 {sybilCount} Fake Accounts
              </text>
              <text x="131" y="340" textAnchor="middle" fill="#fca5a5" fontSize="10">
                Blocked · Zero Trust Gain
              </text>
            </g>
          )}

          {/* Agent Nodes */}
          {coreAgents.map((agent) => {
            const meta = NODE_META[agent.id];
            const st = statusMeta(agent, killSwitch);
            const hl = isHighlighted(agent.id);
            const strokeColor = hl ?? st.color;
            const trustPct = Math.max(0, Math.min(100, agent.trust_score));

            return (
              <g key={agent.id} transform={`translate(${meta.x}, ${meta.y})`}>
                {/* Pulse ring when this agent is actively working */}
                {hl && (
                  <rect
                    x="-92"
                    y="-44"
                    width="184"
                    height="88"
                    rx="18"
                    fill="none"
                    stroke={hl}
                    strokeWidth="2.5"
                    className="pulse-ring"
                  />
                )}

                {/* Main card body */}
                <rect
                  x="-88"
                  y="-40"
                  width="176"
                  height="80"
                  rx="14"
                  fill="#0b1222"
                  stroke={strokeColor}
                  strokeWidth={hl ? "2.5" : "1.8"}
                  filter={hl === "#10b981" ? "url(#glowGreen)" : hl ? "url(#glowBlue)" : undefined}
                />

                {/* Top row: Icon + Name + Status pill */}
                <text x="-74" y="-16" fontSize="13">
                  {meta.glyph}
                </text>
                <text x="-53" y="-16" fill="#f8fafc" fontSize="12.5" fontWeight="700">
                  {agent.name}
                </text>

                {/* Plain-English role */}
                <text x="-74" y="2" fill="#94a3b8" fontSize="10">
                  {meta.friendlyRole} · {st.label}
                </text>

                {/* Mini trust bar */}
                <rect x="-74" y="13" width="108" height="6" rx="3" fill="#1e293b" />
                <rect
                  x="-74"
                  y="13"
                  width={(108 * trustPct) / 100}
                  height="6"
                  rx="3"
                  fill={st.color}
                />
                <text
                  x="74"
                  y="19"
                  textAnchor="end"
                  fill={st.color}
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {agent.trust_score.toFixed(0)}/100
                </text>

                {/* Jobs done subtitle */}
                <text x="-74" y="31" fill="#64748b" fontSize="9.5">
                  {agent.tasks_completed} jobs completed
                </text>

                {/* Floating +4 reward badge at Stage 4 */}
                {stage4Active && !rejected && [activeScout, activeAnalyst, activeVerifier].includes(agent.id) && (
                  <g className="badge-pop">
                    <rect x="34" y="-58" width="54" height="22" rx="11" fill="#065f46" stroke="#10b981" />
                    <text x="61" y="-43" textAnchor="middle" fill="#a7f3d0" fontSize="11" fontWeight="700">
                      +4 ✓
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Kill switch banner */}
          {killSwitch && (
            <g>
              <rect x="245" y="14" width="330" height="34" rx="10" fill="#78350f" stroke="#f59e0b" />
              <text x="410" y="35" textAnchor="middle" fill="#fef3c7" fontSize="12" fontWeight="700">
                Emergency Stop Active — All Agents Paused
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Live 4-step progress strip */}
      <div className="mt-4 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                killSwitch
                  ? "bg-amber-400"
                  : playStage > 0 && playStage < 4
                  ? "animate-pulse bg-sky-400"
                  : "bg-emerald-400"
              }`}
            />
            <span className="font-medium text-slate-200">{stageMessage}</span>
          </div>
          {playStage > 0 && (
            <span className="font-mono text-[11px] text-sky-300">Step {playStage}/4</span>
          )}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              playStage === 4 ? "bg-emerald-400" : "bg-sky-400"
            }`}
            style={{ width: `${playStage === 0 ? 100 : progressPct}%`, opacity: playStage === 0 ? 0.25 : 1 }}
          />
        </div>
      </div>
    </div>
  );
}
