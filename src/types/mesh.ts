export interface Topic {
  id: string;
  title: string;
  prompt: string;
}

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  owner: string;
  capabilities: string[];
  scopes: string[];
  public_key_fingerprint: string;
  trust_score: number;
  status: "active" | "killed" | "suspended";
  tasks_completed: number;
  is_sybil: boolean;
  created_at: string;
}

export interface TaskRecord {
  id: string;
  topic_id: string;
  topic_title: string;
  status: string;
  scout_id: string | null;
  analyst_id: string | null;
  verifier_id: string | null;
  brief: {
    summary: string;
    claims: { text: string; doc_id: string }[];
    engine?: string;
  } | null;
  verdict: {
    passed: boolean;
    checked_claims: number;
    passed_claims: number;
    checks: { claim_index: number; doc_id: string; passed: boolean; reason: string }[];
  } | null;
  receipt_hash: string | null;
  mode: string;
  created_at: string;
}

export interface TrustEvent {
  id: number;
  agent_id: string;
  task_id: string | null;
  delta: number;
  score_before: number;
  score_after: number;
  weight: number;
  event_type: string;
  reason: string;
  created_at: string;
  task_mode?: string | null;
}

export interface AuditLog {
  id: number;
  actor_id: string;
  action: string;
  detail: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface AuditIntegrity {
  valid: boolean;
  checked: number;
  head_hash?: string;
  broken_at_id?: number;
}

export interface GlobalCronTask {
  id: string;
  topic_title: string;
  status: string;
  scout_id?: string | null;
  analyst_id: string | null;
  verifier_id?: string | null;
  receipt_hash?: string | null;
  created_at: string;
}

export interface GlobalCronInfo {
  schedule: string;
  total_runs: number;
  last_run_at: string;
  latest_task: GlobalCronTask | null;
  tasks?: GlobalCronTask[];
  trust_events?: (TrustEvent & { topic_title?: string | null })[];
}

export interface OverviewResponse {
  db_engine: string;
  gemini_configured: boolean;
  gemini_model: string;
  kill_switch: boolean;
  heartbeat_count: number;
  last_heartbeat: string;
  global_cron: GlobalCronInfo;
  topics: Topic[];
  agents: AgentProfile[];
  tasks: TaskRecord[];
  trust_events: TrustEvent[];
  audit_logs: AuditLog[];
  audit_integrity: AuditIntegrity;
}

export interface AttackReport {
  attack: string;
  title: string;
  blocked: boolean;
  what_tried: string;
  network_response: string;
  reputation_before: number;
  reputation_after: number;
  delta: number;
  target_agent: string;
  proof: Record<string, unknown>;
}
