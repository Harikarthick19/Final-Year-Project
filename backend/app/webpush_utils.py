from __future__ import annotations

import base64
import json
import os
import secrets
import struct
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
import jwt
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

BASE_DIR = Path(__file__).resolve().parent.parent
VAPID_KEY_FILE = BASE_DIR / ".vapid_keys.json"


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(val: str) -> bytes:
    pad = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(val + pad)


def _generate_vapid_keypair() -> dict[str, str]:
    priv = ec.generate_private_key(ec.SECP256R1())
    pub_bytes = priv.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    priv_pem = priv.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    return {
        "public_key": _b64u_encode(pub_bytes),
        "private_key_pem": priv_pem,
    }


def load_or_create_vapid_keys() -> dict[str, str]:
    env_pub = os.getenv("VAPID_PUBLIC_KEY", "").strip()
    env_priv = os.getenv("VAPID_PRIVATE_KEY_PEM", "").strip()
    if env_pub and env_priv:
        return {"public_key": env_pub, "private_key_pem": env_priv}

    if VAPID_KEY_FILE.exists():
        try:
            data = json.loads(VAPID_KEY_FILE.read_text("utf-8"))
            if data.get("public_key") and data.get("private_key_pem"):
                return data
        except (OSError, ValueError):
            pass

    data = _generate_vapid_keypair()
    try:
        VAPID_KEY_FILE.write_text(json.dumps(data, indent=2), "utf-8")
    except OSError:
        pass
    return data


def get_vapid_public_key() -> str:
    return load_or_create_vapid_keys()["public_key"]


def _encrypt_rfc8291_aes128gcm(
    plaintext: bytes,
    ua_p256dh_b64: str,
    auth_b64: str,
) -> bytes:
    ua_pub_bytes = _b64u_decode(ua_p256dh_b64)
    auth_secret = _b64u_decode(auth_b64)

    ua_pub_key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub_bytes)
    as_priv_key = ec.generate_private_key(ec.SECP256R1())
    as_pub_bytes = as_priv_key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )

    shared_secret = as_priv_key.exchange(ec.ECDH(), ua_pub_key)

    prk_key = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=auth_secret,
        info=b"WebPush: info\x00" + ua_pub_bytes + as_pub_bytes,
    ).derive(shared_secret)

    content_salt = secrets.token_bytes(16)
    cek = HKDF(
        algorithm=hashes.SHA256(),
        length=16,
        salt=content_salt,
        info=b"Content-Encoding: aes128gcm\x00",
    ).derive(prk_key)
    nonce = HKDF(
        algorithm=hashes.SHA256(),
        length=12,
        salt=content_salt,
        info=b"Content-Encoding: nonce\x00",
    ).derive(prk_key)

    ciphertext = AESGCM(cek).encrypt(nonce, plaintext + b"\x02", None)
    header = content_salt + struct.pack(">IB", 4096, len(as_pub_bytes)) + as_pub_bytes
    return header + ciphertext


def send_web_push(
    *,
    endpoint: str,
    p256dh: str,
    auth: str,
    payload: dict[str, Any],
    ttl_seconds: int = 45,
) -> dict[str, Any]:
    """Send an encrypted Web Push message (RFC 8291 + VAPID)."""
    keys = load_or_create_vapid_keys()
    parsed = urlparse(endpoint)
    audience = f"{parsed.scheme}://{parsed.netloc}"
    now = datetime.now(timezone.utc)

    token = jwt.encode(
        {
            "aud": audience,
            "exp": int((now + timedelta(hours=12)).timestamp()),
            "sub": "mailto:dispatch-support@logicore.example",
        },
        keys["private_key_pem"],
        algorithm="ES256",
    )

    plaintext = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    body = _encrypt_rfc8291_aes128gcm(plaintext, p256dh, auth)

    try:
        resp = httpx.post(
            endpoint,
            content=body,
            headers={
                "Content-Type": "application/octet-stream",
                "Content-Encoding": "aes128gcm",
                "TTL": str(ttl_seconds),
                "Urgency": "high",
                "Authorization": f"vapid t={token}, k={keys['public_key']}",
            },
            timeout=6.0,
        )
        return {
            "ok": 200 <= resp.status_code < 300,
            "status_code": resp.status_code,
            "expired": resp.status_code in (404, 410),
        }
    except Exception as exc:
        return {
            "ok": False,
            "status_code": 0,
            "expired": False,
            "error": str(exc),
        }
