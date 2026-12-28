"""Dual-engine database layer: SQLite locally, Neon Postgres on Vercel.

Supports zero-login multi-tenant isolation via `workspace_id` (sent by the
browser in the `X-Workspace-Id` header). CLI scripts default to "default".
"""

import contextvars
import json
import os
import re
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

from api.crypto_utils import generate_keypair, sha256_hex

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
USE_POSTGRES = DATABASE_URL.startswith("postgres://") or DATABASE_URL.startswith(
    "postgresql://"
)
SQLITE_PATH = Path(os.getenv("MERITMESH_SQLITE_PATH", "meritmesh.db"))

_current_workspace: contextvars.ContextVar[str] = contextvars.ContextVar(
    "meritmesh_workspace", default="default"
)
_init_lock = threading.Lock()
_initialized = False


def sanitize_workspace_id(raw: Optional[str]) -> str:
    """Keep workspace IDs strictly alphanumeric + dashes (max 48 chars)."""
    if not raw:
        return "default"
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", raw.strip())[:48]
    return cleaned or "default"


def set_workspace(raw: Optional[str]) -> str:
    ws = sanitize_workspace_id(raw)
    _current_workspace.set(ws)
    return ws


def get_workspace() -> str:
    return _current_workspace.get()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _connect():
    if USE_POSTGRES:
        import psycopg
        from psycopg.rows import dict_row

        dsn = DATABASE_URL.replace("postgres://", "postgresql://", 1)
        return psycopg.connect(dsn, row_factory=dict_row, autocommit=True)
    conn = sqlite3.connect(str(SQLITE_PATH), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def _sql(query: str) -> str:
    return query.replace("?", "%s") if USE_POSTGRES else query


def fetch_all(query: str, params: tuple = ()) -> List[Dict[str, Any]]:
    with _connect() as conn:
        cur = conn.execute(_sql(query), params)
        return [dict(r) for r in cur.fetchall()]


def fetch_one(query: str, params: tuple = ()) -> Optional[Dict[str, Any]]:
    with _connect() as conn:
        cur = conn.execute(_sql(query), params)
        row = cur.fetchone()
        return dict(row) if row else None


def execute(query: str, params: tuple = ()) -> None:
    with _connect() as conn:
        conn.execute(_sql(query), params)
        if not USE_POSTGRES:
            conn.commit()


def _needs_workspace_migration(conn) -> bool:
    """Detect v1 tables (created before workspace_id) so we can upgrade cleanly."""
    try:
        if USE_POSTGRES:
            cur = conn.execute(
                """
                SELECT column_name FROM information_schema.columns
                WHERE table_name = 'agents' AND column_name = 'workspace_id'
                """
            )
            exists_tbl = conn.execute(
                """
                SELECT table_name FROM information_schema.tables
                WHERE table_name = 'agents'
                """
            ).fetchone()
            return bool(exists_tbl) and cur.fetchone() is None
        tbl = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='agents'"
        ).fetchone()
        if not tbl:
            return False
        cols = [r[1] for r in conn.execute("PRAGMA table_info(agents)").fetchall()]
        return "workspace_id" not in cols
    except Exception:
        return False


def create_tables() -> None:
    pk_auto = "SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    with _connect() as conn:
        if _needs_workspace_migration(conn):
            for table in ["trust_events", "audit_logs", "tasks", "agent_keys", "agents", "system_state"]:
                conn.execute(f"DROP TABLE IF EXISTS {table}")
            if not USE_POSTGRES:
                conn.commit()

        statements = [
            """
            CREATE TABLE IF NOT EXISTS agents (
                workspace_id TEXT NOT NULL,
                id TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                owner TEXT NOT NULL,
                capabilities_json TEXT NOT NULL,
                scopes_json TEXT NOT NULL,
                public_key TEXT NOT NULL,
                trust_score REAL NOT NULL DEFAULT 50.0,
                status TEXT NOT NULL DEFAULT 'active',
                tasks_completed INTEGER NOT NULL DEFAULT 0,
                is_sybil INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                PRIMARY KEY (workspace_id, id)
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS agent_keys (
                workspace_id TEXT NOT NULL,
                agent_id TEXT NOT NULL,
                private_key TEXT NOT NULL,
                PRIMARY KEY (workspace_id, agent_id)
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS tasks (
                workspace_id TEXT NOT NULL,
                id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                topic_title TEXT NOT NULL,
                status TEXT NOT NULL,
                scout_id TEXT,
                analyst_id TEXT,
                verifier_id TEXT,
                brief_json TEXT,
                verdict_json TEXT,
                receipt_hash TEXT,
                mode TEXT NOT NULL DEFAULT 'normal',
                created_at TEXT NOT NULL,
                PRIMARY KEY (workspace_id, id)
            )
            """,
            f"""
            CREATE TABLE IF NOT EXISTS trust_events (
                id {pk_auto},
                workspace_id TEXT NOT NULL,
                agent_id TEXT NOT NULL,
                task_id TEXT,
                delta REAL NOT NULL,
                score_before REAL NOT NULL,
                score_after REAL NOT NULL,
                weight REAL NOT NULL DEFAULT 1.0,
                event_type TEXT NOT NULL,
                reason TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """,
            f"""
            CREATE TABLE IF NOT EXISTS audit_logs (
                id {pk_auto},
                workspace_id TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                action TEXT NOT NULL,
                detail_json TEXT NOT NULL,
                prev_hash TEXT NOT NULL,
                entry_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS system_state (
                workspace_id TEXT NOT NULL,
                key TEXT NOT NULL,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (workspace_id, key)
            )
            """,
        ]
        for stmt in statements:
            conn.execute(stmt)
        # Ensure existing rogue-draft rows are strictly separated from production analyst roles
        conn.execute(
            "UPDATE agents SET role = 'rogue', capabilities_json = '[\"attack_simulation\"]' WHERE id = 'rogue-draft'"
        )
        if not USE_POSTGRES:
            conn.commit()


def get_state(key: str, default: str = "") -> str:
    ws = get_workspace()
    row = fetch_one(
        "SELECT value FROM system_state WHERE workspace_id = ? AND key = ?",
        (ws, key),
    )
    return row["value"] if row else default


def set_state(key: str, value: str) -> None:
    ws = get_workspace()
    now = utc_now()
    existing = fetch_one(
        "SELECT key FROM system_state WHERE workspace_id = ? AND key = ?",
        (ws, key),
    )
    if existing:
        execute(
            "UPDATE system_state SET value = ?, updated_at = ? WHERE workspace_id = ? AND key = ?",
            (value, now, ws, key),
        )
    else:
        execute(
            "INSERT INTO system_state (workspace_id, key, value, updated_at) VALUES (?, ?, ?, ?)",
            (ws, key, value, now),
        )


def is_kill_switch_active() -> bool:
    return get_state("kill_switch", "false") == "true"


def record_nonce(nonce: str) -> bool:
    """Return True if nonce is fresh and saved; False if replayed."""
    raw = get_state("used_nonces", "[]")
    try:
        nonces: List[str] = json.loads(raw)
    except json.JSONDecodeError:
        nonces = []
    if nonce in nonces:
        return False
    nonces.append(nonce)
    set_state("used_nonces", json.dumps(nonces[-200:]))
    return True


def append_audit(actor_id: str, action: str, detail: Dict[str, Any]) -> Dict[str, Any]:
    """Append a tamper-evident hash-chained row for the current workspace."""
    ws = get_workspace()
    last = fetch_one(
        "SELECT entry_hash FROM audit_logs WHERE workspace_id = ? ORDER BY id DESC LIMIT 1",
        (ws,),
    )
    prev_hash = last["entry_hash"] if last else "GENESIS"
    now = utc_now()
    detail_json = json.dumps(detail, sort_keys=True)
    entry_hash = sha256_hex(
        {
            "workspace_id": ws,
            "prev_hash": prev_hash,
            "actor_id": actor_id,
            "action": action,
            "detail_json": detail_json,
            "created_at": now,
        }
    )
    execute(
        """
        INSERT INTO audit_logs (workspace_id, actor_id, action, detail_json, prev_hash, entry_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (ws, actor_id, action, detail_json, prev_hash, entry_hash, now),
    )
    return {
        "actor_id": actor_id,
        "action": action,
        "detail": detail,
        "prev_hash": prev_hash,
        "entry_hash": entry_hash,
        "created_at": now,
    }


def verify_audit_chain() -> Dict[str, Any]:
    """Recompute every SHA-256 link in the current workspace's audit log."""
    ws = get_workspace()
    rows = fetch_all(
        "SELECT * FROM audit_logs WHERE workspace_id = ? ORDER BY id ASC",
        (ws,),
    )
    expected_prev = "GENESIS"
    for row in rows:
        recomputed = sha256_hex(
            {
                "workspace_id": ws,
                "prev_hash": row["prev_hash"],
                "actor_id": row["actor_id"],
                "action": row["action"],
                "detail_json": row["detail_json"],
                "created_at": row["created_at"],
            }
        )
        if row["prev_hash"] != expected_prev or row["entry_hash"] != recomputed:
            return {
                "valid": False,
                "checked": len(rows),
                "broken_at_id": row["id"],
            }
        expected_prev = row["entry_hash"]
    return {
        "valid": True,
        "checked": len(rows),
        "head_hash": expected_prev,
    }


def ensure_workspace_seeded() -> None:
    """Create starter agents for the current workspace once (idempotent)."""
    ws = get_workspace()
    existing = fetch_one("SELECT COUNT(*) AS cnt FROM agents WHERE workspace_id = ?", (ws,))
    if existing and existing["cnt"] > 0:
        return

    now = utc_now()
    starter_agents = [
        {
            "id": "scout-alpha",
            "name": "Scout-Alpha",
            "role": "scout",
            "owner": "MeritMesh Core Guild",
            "capabilities": ["corpus_search", "evidence_hashing"],
            "scopes": ["read:corpus", "discover:peers"],
            "trust_score": 78.0,
            "tasks_completed": 12,
        },
        {
            "id": "analyst-nova",
            "name": "Analyst-Nova",
            "role": "analyst",
            "owner": "MeritMesh Core Guild",
            "capabilities": ["brief_synthesis", "citation_linking"],
            "scopes": ["draft:brief", "read:evidence"],
            "trust_score": 82.0,
            "tasks_completed": 14,
        },
        {
            "id": "analyst-backup",
            "name": "Analyst-Vega",
            "role": "analyst",
            "owner": "OpenResearch Lab (Test)",
            "capabilities": ["brief_synthesis", "citation_linking"],
            "scopes": ["draft:brief", "read:evidence"],
            "trust_score": 68.0,
            "tasks_completed": 6,
        },
        {
            "id": "verifier-prime",
            "name": "Verifier-Prime",
            "role": "verifier",
            "owner": "MeritMesh Audit Council",
            "capabilities": ["citation_audit", "receipt_signing"],
            "scopes": ["issue:verdict", "sign:receipt", "slash:trust"],
            "trust_score": 91.0,
            "tasks_completed": 21,
        },
        {
            "id": "rogue-draft",
            "name": "Rogue-Draft",
            "role": "rogue",
            "owner": "Unknown Sandbox Account",
            "capabilities": ["attack_simulation"],
            "scopes": ["attack:test"],
            "trust_score": 48.0,
            "tasks_completed": 1,
        },
    ]

    for a in starter_agents:
        pub_key, priv_key = generate_keypair()
        execute(
            """
            INSERT INTO agents (
                workspace_id, id, name, role, owner, capabilities_json, scopes_json,
                public_key, trust_score, status, tasks_completed, is_sybil, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?)
            """,
            (
                ws,
                a["id"],
                a["name"],
                a["role"],
                a["owner"],
                json.dumps(a["capabilities"]),
                json.dumps(a["scopes"]),
                pub_key,
                a["trust_score"],
                a["tasks_completed"],
                now,
            ),
        )
        execute(
            "INSERT INTO agent_keys (workspace_id, agent_id, private_key) VALUES (?, ?, ?)",
            (ws, a["id"], priv_key),
        )

    set_state("kill_switch", "false")
    set_state("heartbeat_count", "0")
    set_state("last_heartbeat", "")
    set_state("used_nonces", "[]")
    append_audit(
        "system",
        "network_initialized",
        {"agents_seeded": len(starter_agents)},
    )


def ensure_db() -> None:
    """Ensure tables exist once per cold start, and current workspace is seeded."""
    global _initialized
    if not _initialized:
        with _init_lock:
            if not _initialized:
                create_tables()
                _initialized = True
    ensure_workspace_seeded()


def reset_demo_network() -> Dict[str, Any]:
    """Reset ONLY the current visitor's workspace back to clean starter state."""
    ws = get_workspace()
    for table in ["trust_events", "audit_logs", "tasks", "agent_keys", "agents", "system_state"]:
        execute(f"DELETE FROM {table} WHERE workspace_id = ?", (ws,))
    ensure_workspace_seeded()
    return {"status": "reset", "workspace_id": ws}
