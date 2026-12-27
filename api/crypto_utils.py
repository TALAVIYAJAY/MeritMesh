"""Ed25519 signing, verification, and SHA-256 hashing helpers.

All cryptographic checks for agent identity and the audit chain live here.
"""

import base64
import hashlib
import json
import secrets
from typing import Any, Tuple

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)


def canonical_json(data: Any) -> bytes:
    """Serialize data deterministically so signatures always match."""
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sha256_hex(data: Any) -> str:
    """Return SHA-256 hex digest for a string, bytes, or JSON-serializable object."""
    if isinstance(data, bytes):
        raw = data
    elif isinstance(data, str):
        raw = data.encode("utf-8")
    else:
        raw = canonical_json(data)
    return hashlib.sha256(raw).hexdigest()


def generate_keypair() -> Tuple[str, str]:
    """Generate a new (public_key_b64, private_key_b64) Ed25519 keypair."""
    priv = Ed25519PrivateKey.generate()
    pub = priv.public_key()
    pub_raw = pub.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    priv_raw = priv.private_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PrivateFormat.Raw,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return (
        base64.b64encode(pub_raw).decode("ascii"),
        base64.b64encode(priv_raw).decode("ascii"),
    )


def key_fingerprint(public_key_b64: str) -> str:
    """Short human-readable fingerprint for UI cards."""
    return f"ed25519:{sha256_hex(public_key_b64)[:12]}"


def sign_payload(private_key_b64: str, payload: Any) -> str:
    """Sign any JSON payload using an agent's private Ed25519 key."""
    priv_raw = base64.b64decode(private_key_b64.encode("ascii"))
    priv = Ed25519PrivateKey.from_private_bytes(priv_raw)
    signature = priv.sign(canonical_json(payload))
    return base64.b64encode(signature).decode("ascii")


def verify_signature(public_key_b64: str, payload: Any, signature_b64: str) -> bool:
    """Verify an Ed25519 signature against a public key and payload."""
    if not public_key_b64 or not signature_b64:
        return False
    try:
        pub_raw = base64.b64decode(public_key_b64.encode("ascii"))
        sig_raw = base64.b64decode(signature_b64.encode("ascii"))
        pub = Ed25519PublicKey.from_public_bytes(pub_raw)
        pub.verify(sig_raw, canonical_json(payload))
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def make_nonce() -> str:
    """Return a random single-use nonce for anti-replay protection."""
    return secrets.token_hex(12)
