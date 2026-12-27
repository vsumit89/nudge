"""
The sandbox's only way out. It runs in its own container next to the sandbox and holds the
model key, so the agent never sees it. It forwards chat requests to one address, nothing else.

The agent can run any command, so it could also call this directly. That's why the model and the
number of calls are checked here, and why each call's token use is printed: the API reads it with
`docker logs`, so every call is paid for in the open.

Only the standard library, because it runs inside the sandbox image.
"""

import json
import os
import re
import sys
import threading
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

TARGET = urlsplit(os.environ["MODEL_BASE_URL"].rstrip("/") + "/chat/completions")
KEY = os.environ["MODEL_API_KEY"]
SESSION = os.environ.get("SESSION_ID", "")
MODEL = os.environ["MODEL_ID"]
MAX_CALLS = int(os.environ["MAX_CALLS"])
MAX_BODY = 32 * 1024 * 1024  # Sarvam's own limit

KEEP = 64 * 1024  # bytes of a reply's end, where its token use is

_calls = 0
_lock = threading.Lock()


def count_call() -> bool:
    """False once this run has used up its calls."""
    global _calls
    with _lock:
        _calls += 1
        return _calls <= MAX_CALLS


def report(tail: bytes) -> None:
    """Prints the token use at the end of a reply, streamed or not."""
    decoder, text = json.JSONDecoder(), tail.decode(errors="replace")
    for found in reversed([m.end() for m in re.finditer(r'"usage"\s*:\s*(?=\{)', text)]):
        try:
            print(json.dumps({"usage": decoder.raw_decode(text, found)[0]}), flush=True)
            return
        except ValueError:
            continue
    print(json.dumps({"usage": None}), flush=True)


class Proxy(BaseHTTPRequestHandler):
    # HTTP/1.0: the end of the reply is the end of the connection, so streaming needs no framing.
    protocol_version = "HTTP/1.0"

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if self.path != "/v1/chat/completions" or not 0 < size <= MAX_BODY:
            return self.refuse(404, "Only chat requests are allowed from the sandbox.")
        try:
            body = json.loads(self.rfile.read(size))
            allowed = body["model"] == MODEL
        except (ValueError, KeyError, TypeError):
            allowed = False
        if not allowed:
            return self.refuse(403, f"Only {MODEL} can be used in this run.")
        if not count_call():
            return self.refuse(403, "This run has used all its model calls.")
        if body.get("stream"):
            body["stream_options"] = {"include_usage": True}
        connect = HTTPConnection if TARGET.scheme == "http" else HTTPSConnection
        upstream = connect(TARGET.hostname, TARGET.port, timeout=600)
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {KEY}",
            "api-subscription-key": KEY,  # Sarvam reads the key here
        }
        if SESSION:
            headers["x-session-affinity"] = SESSION  # lets Sarvam reuse cached input, which is cheaper
        try:
            upstream.request("POST", TARGET.path, json.dumps(body).encode(), headers)
            reply = upstream.getresponse()
        except (OSError, HTTPException) as e:
            return self.refuse(502, f"Couldn't reach the model: {type(e).__name__}")
        self.send_response(reply.status)
        self.send_header("Content-Type", reply.getheader("Content-Type", "application/json"))
        if wait := reply.getheader("Retry-After"):
            self.send_header("Retry-After", wait)
        self.end_headers()
        tail = b""
        try:
            while chunk := reply.read1(65536):  # read1 passes words on as they arrive
                tail = (tail + chunk)[-KEEP:]
                self.wfile.write(chunk)
                self.wfile.flush()
        except (OSError, HTTPException):
            pass  # one side hung up; closing the connection tells the other
        finally:
            upstream.close()
            if reply.status == 200:
                report(tail)

    def refuse(self, status: int, message: str):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"error": {"message": message}}).encode())

    def log_message(self, *args):
        pass  # requests contain the customer's code


if __name__ == "__main__":
    print("ready", flush=True)
    try:
        ThreadingHTTPServer(("0.0.0.0", 8080), Proxy).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
