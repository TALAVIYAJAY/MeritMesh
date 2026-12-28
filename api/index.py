"""MeritMesh FastAPI entrypoint (Vercel serverless + local uvicorn).

All routes live under /api/py/* so vercel.json can rewrite cleanly alongside
Next.js 15 App Router.
"""

import json
import os
from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from api.agents import GEMINI_MODEL, run_collaborative_task
from api.attacks import (
    run_all_attacks,
    run_bad_work_attack,
    run_fake_reviews_attack,
    run_impersonation_attack,
)
from api.corpus import TOPICS
from api.crypto_utils import key_fingerprint
from api.db import (
    USE_POSTGRES,
    append_audit,
    ensure_db,
    execute,
    fetch_all,
    fetch_one,
    get_state,
    get_workspace,
    is_kill_switch_active,
    reset_demo_network,
    set_state,
    set_workspace,
    utc_now,
    verify_audit_chain,
)

app = FastAPI(title="MeritMesh API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _format_agent(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "owner": row["owner"],
        "capabilities": json.loads(row["capabilities_json"]),
        "scopes": json.loads(row["scopes_json"]),
        "public_key_fingerprint": key_fingerprint(row["public_key"]),
        "trust_score": round(float(row["trust_score"]), 2),
        "status": row["status"],
        "tasks_completed": row["tasks_completed"],
        "is_sybil": bool(row["is_sybil"]),
        "created_at": row["created_at"],
    }


class RunTaskRequest(BaseModel):
    topic_id: str = "edtech-ai-tutors"


class KillAgentRequest(BaseModel):
    status: str  # "killed" or "active"


class GlobalKillRequest(BaseModel):
    active: bool


@app.middleware("http")
async def _bootstrap_db(request, call_next):
    set_workspace(request.headers.get("X-Workspace-Id"))
    ensure_db()
    return await call_next(request)


@app.get("/api/py/health")
def health():
    ws = get_workspace()
    agents = fetch_one("SELECT COUNT(*) AS cnt FROM agents WHERE workspace_id = ?", (ws,))
    tasks = fetch_one("SELECT COUNT(*) AS cnt FROM tasks WHERE workspace_id = ?", (ws,))
    return {
        "status": "ok",
        "workspace_id": ws,
        "db_engine": "postgres" if USE_POSTGRES else "sqlite",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "gemini_model": GEMINI_MODEL,
        "kill_switch": is_kill_switch_active(),
        "agents": agents["cnt"] if agents else 0,
        "tasks": tasks["cnt"] if tasks else 0,
    }


@app.get("/api/py/overview")
def overview():
    ws = get_workspace()
    agent_rows = fetch_all(
        "SELECT * FROM agents WHERE workspace_id = ? ORDER BY is_sybil ASC, trust_score DESC",
        (ws,),
    )
    tasks = fetch_all(
        "SELECT * FROM tasks WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 12",
        (ws,),
    )
    trust_events = fetch_all(
        """
        SELECT te.*, t.mode AS task_mode
        FROM trust_events te
        LEFT JOIN tasks t
          ON te.workspace_id = t.workspace_id AND te.task_id = t.id
        WHERE te.workspace_id = ?
        ORDER BY te.id DESC
        LIMIT 50
        """,
        (ws,),
    )
    audit_rows = fetch_all(
        "SELECT * FROM audit_logs WHERE workspace_id = ? ORDER BY id DESC LIMIT 25",
        (ws,),
    )

    # Read-only global 24/7 scheduled cron summary + full history (never wiped by user Reset!)
    cron_ws = "global-cron"
    cron_tasks = fetch_all(
        "SELECT id, topic_title, status, scout_id, analyst_id, verifier_id, receipt_hash, created_at FROM tasks WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 30",
        (cron_ws,),
    )
    cron_last_task = cron_tasks[0] if cron_tasks else None
    cron_trust_events = fetch_all(
        """
        SELECT te.*, t.mode AS task_mode, t.topic_title AS topic_title
        FROM trust_events te
        LEFT JOIN tasks t
          ON te.workspace_id = t.workspace_id AND te.task_id = t.id
        WHERE te.workspace_id = ?
        ORDER BY te.id DESC
        LIMIT 50
        """,
        (cron_ws,),
    )
    cron_count_row = fetch_one(
        "SELECT value FROM system_state WHERE workspace_id = ? AND key = 'heartbeat_count'",
        (cron_ws,),
    )
    cron_last_row = fetch_one(
        "SELECT value FROM system_state WHERE workspace_id = ? AND key = 'last_heartbeat'",
        (cron_ws,),
    )

    return {
        "db_engine": "postgres" if USE_POSTGRES else "sqlite",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "gemini_model": GEMINI_MODEL,
        "kill_switch": is_kill_switch_active(),
        "heartbeat_count": int(get_state("heartbeat_count", "0") or 0),
        "last_heartbeat": get_state("last_heartbeat", ""),
        "global_cron": {
            "schedule": "Every 1 hour",
            "total_runs": int(cron_count_row["value"]) if cron_count_row and cron_count_row["value"] else 0,
            "last_run_at": cron_last_row["value"] if cron_last_row else "",
            "latest_task": cron_last_task,
            "tasks": cron_tasks,
            "trust_events": cron_trust_events,
        },
        "topics": TOPICS,
        "agents": [_format_agent(r) for r in agent_rows],
        "tasks": [
            {
                **t,
                "brief": json.loads(t["brief_json"]) if t["brief_json"] else None,
                "verdict": json.loads(t["verdict_json"]) if t["verdict_json"] else None,
            }
            for t in tasks
        ],
        "trust_events": trust_events,
        "audit_logs": [
            {
                **a,
                "detail": json.loads(a["detail_json"]) if a["detail_json"] else {},
            }
            for a in audit_rows
        ],
        "audit_integrity": verify_audit_chain(),
    }


@app.post("/api/py/tasks/run")
def run_task(req: RunTaskRequest):
    return run_collaborative_task(topic_id=req.topic_id)


@app.post("/api/py/attacks/{attack_name}")
def trigger_attack(attack_name: str):
    if attack_name == "impersonation":
        return run_impersonation_attack()
    if attack_name == "fake_reviews":
        return run_fake_reviews_attack()
    if attack_name == "bad_work":
        return run_bad_work_attack()
    if attack_name == "all":
        return run_all_attacks()
    raise HTTPException(status_code=404, detail=f"Unknown attack '{attack_name}'")


@app.post("/api/py/agents/{agent_id}/status")
def set_agent_status(agent_id: str, req: KillAgentRequest):
    if req.status not in {"active", "killed"}:
        raise HTTPException(status_code=400, detail="status must be 'active' or 'killed'")
    ws = get_workspace()
    agent = fetch_one(
        "SELECT id, name FROM agents WHERE workspace_id = ? AND id = ?",
        (ws, agent_id),
    )
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    execute(
        "UPDATE agents SET status = ? WHERE workspace_id = ? AND id = ?",
        (req.status, ws, agent_id),
    )
    append_audit(
        "human-operator",
        "agent_killed" if req.status == "killed" else "agent_resumed",
        {"agent_id": agent_id, "agent_name": agent["name"]},
    )
    return {"agent_id": agent_id, "status": req.status}


@app.post("/api/py/control/kill-switch")
def toggle_kill_switch(req: GlobalKillRequest):
    set_state("kill_switch", "true" if req.active else "false")
    append_audit(
        "human-operator",
        "global_kill_switch_on" if req.active else "global_kill_switch_off",
        {"active": req.active},
    )
    return {"kill_switch": req.active}


@app.post("/api/py/cron/tick")
def cron_heartbeat(scope: Optional[str] = None):
    """Autonomous scheduled heartbeat.

    Pass `?scope=global` (used by the 6-hour GitHub Actions cron) to record
    runs into the shared read-only `global-cron` workspace.
    """
    if scope == "global":
        set_workspace("global-cron")
        ensure_db()

    if is_kill_switch_active():
        append_audit("cron-heartbeat", "heartbeat_blocked_by_kill_switch", {})
        return {"status": "stopped", "message": "Kill switch is active; heartbeat skipped."}

    count = int(get_state("heartbeat_count", "0") or 0)
    topic = TOPICS[count % len(TOPICS)]
    set_state("heartbeat_count", str(count + 1))
    set_state("last_heartbeat", utc_now())

    result = run_collaborative_task(topic_id=topic["id"], mode="autonomous_cron")
    append_audit(
        "cron-heartbeat",
        "heartbeat_completed",
        {"tick": count + 1, "topic_id": topic["id"], "task_status": result.get("status")},
    )
    return {"tick": count + 1, "topic": topic, "result": result, "scope": get_workspace()}


@app.get("/api/py/audit/verify")
def audit_verify():
    return verify_audit_chain()


@app.post("/api/py/demo/reset")
def demo_reset():
    return reset_demo_network()
