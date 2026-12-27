"""One-command CLI verifier for MeritMesh's 3 required attacks + audit chain.

Usage:
    python -m scripts.run_attacks
"""

from api.agents import run_collaborative_task
from api.attacks import run_all_attacks
from api.db import ensure_db, reset_demo_network, verify_audit_chain


def main() -> None:
    ensure_db()
    reset_demo_network()

    print("\n=== MeritMesh Live Verification ===")
    print("1) Running normal 3-agent collaborative task...")
    task = run_collaborative_task("edtech-ai-tutors")
    assert task["status"] == "verified", f"Expected verified task, got {task}"
    print(
        f"   PASS  Task {task['task_id']} verified by {task['discovery']['verifier']['name']} "
        f"(receipt: {task['receipt_hash']}, engine: {task['brief'].get('engine')})"
    )

    print("\n2) Running all 3 adversarial attack simulations...")
    attacks = run_all_attacks()
    for key, report in attacks.items():
        status = "BLOCKED" if report["blocked"] else "FAILED"
        print(
            f"   [{status}] {report['title']}\n"
            f"            Tried:  {report['what_tried']}\n"
            f"            Result: {report['network_response']}\n"
            f"            Trust:  {report['reputation_before']} -> {report['reputation_after']} ({report['delta']:+})"
        )
        assert report["blocked"], f"Attack '{key}' was not blocked!"

    print("\n3) Verifying SHA-256 tamper-evident audit chain...")
    chain = verify_audit_chain()
    assert chain["valid"], f"Audit chain broken: {chain}"
    print(f"   PASS  Audit chain intact ({chain['checked']} entries, head={chain['head_hash'][:16]}...)")
    print("\nAll checks passed!\n")


if __name__ == "__main__":
    main()
