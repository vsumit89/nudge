"""
Talking to Google: the two halves of "Sign in with Google" (OpenID Connect).

1. authorize_url(): where we send the browser. Google shows its account
   picker, then redirects back to our callback with ?code=...&state=...
2. exchange_code(): our server trades that one-time code for an ID token,
   a signed statement from Google saying who the user is.
"""

import base64
import hashlib
import json
import secrets
import time
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.config import settings

AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


@dataclass(frozen=True)
class FlowSecrets:
    """Random values made fresh for every sign-in attempt.

    state:    sent to Google and must come back unchanged. Proves the callback
              belongs to a sign-in *this browser* started (stops login CSRF).
    nonce:    Google copies it into the ID token. Proves the token was minted
              for this attempt, not replayed from an old one.
    verifier: PKCE. We send Google only its SHA-256 (the "challenge"); at the
              exchange we reveal the verifier. A stolen code is useless
              without it.
    """

    state: str
    nonce: str
    verifier: str

    @staticmethod
    def new() -> "FlowSecrets":
        return FlowSecrets(secrets.token_urlsafe(32), secrets.token_urlsafe(32), secrets.token_urlsafe(48))


def authorize_url(flow: FlowSecrets) -> str:
    challenge = _b64url(hashlib.sha256(flow.verifier.encode()).digest())
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": settings.google_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": flow.state,
        "nonce": flow.nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",  # always show the account picker
    }
    return f"{AUTHORIZE_ENDPOINT}?{urlencode(params)}"


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str  # Google's permanent user id
    email: str
    email_verified: bool
    name: str
    picture: str | None


class GoogleAuthError(Exception):
    pass


async def exchange_code(code: str, flow: FlowSecrets) -> GoogleIdentity:
    # Server-to-server call. The client secret proves this request comes from Nudge.
    async with httpx.AsyncClient(timeout=10) as client:
        res = await client.post(
            TOKEN_ENDPOINT,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": flow.verifier,
            },
        )
    if res.status_code != 200:
        raise GoogleAuthError(f"token endpoint said {res.status_code}: {res.text[:200]}")

    id_token = res.json().get("id_token")
    if not id_token:
        raise GoogleAuthError("no id_token in response")

    claims = _read_id_token(id_token)

    # Checks required by the OpenID Connect spec (section 3.1.3.7).
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleAuthError("wrong issuer")
    if claims.get("aud") != settings.google_client_id:
        raise GoogleAuthError("token was issued for a different app")
    if claims.get("exp", 0) < time.time():
        raise GoogleAuthError("token expired")
    if not secrets.compare_digest(claims.get("nonce", ""), flow.nonce):
        raise GoogleAuthError("nonce mismatch")

    return GoogleIdentity(
        sub=claims["sub"],
        email=claims.get("email", ""),
        email_verified=bool(claims.get("email_verified")),
        name=claims.get("name", ""),
        picture=claims.get("picture"),
    )


def _read_id_token(id_token: str) -> dict:
    """Decode the JWT's payload (the middle of header.payload.signature).

    We don't verify the signature, on purpose: the spec allows skipping it
    when the token came straight from the provider's token endpoint over
    HTTPS, which is exactly what just happened. Our own server fetched it, so
    nobody could have tampered with it on the way. (A token that arrived
    through the browser, or from any other party, WOULD need the signature
    checked against Google's public keys.)
    """
    try:
        payload = id_token.split(".")[1]
        payload += "=" * (-len(payload) % 4)  # restore base64 padding
        return json.loads(base64.urlsafe_b64decode(payload))
    except (IndexError, ValueError) as e:
        raise GoogleAuthError("malformed id_token") from e
