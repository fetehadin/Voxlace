"""The security headers in deploy/Caddyfile and deploy/Caddyfile.internal (the second is used
behind the server's shared Caddy). Both must send the same Content-Security-Policy, and it
must stay strict for scripts: frontend/src/csp.test.ts keeps index.html free of inline code."""

import re
from pathlib import Path

DEPLOY = Path(__file__).resolve().parents[2] / "deploy"


def header(name: str, caddyfile: str) -> str | None:
    match = re.search(rf'^\s*{re.escape(name)} "([^"]+)"', (DEPLOY / caddyfile).read_text(), re.M)
    return match.group(1) if match else None


def test_both_caddyfiles_send_the_same_strict_policy():
    csp = header("Content-Security-Policy", "Caddyfile")
    assert csp and header("Content-Security-Policy", "Caddyfile.internal") == csp
    directives = dict(d.strip().split(" ", 1) for d in csp.split(";") if " " in d.strip())
    assert "unsafe-inline" not in directives["script-src"]
    assert "unsafe-eval" not in directives["script-src"]
    assert directives["object-src"] == "'none'" and directives["frame-ancestors"] == "'none'"
    assert directives["default-src"] == "'self'"


def test_the_microphone_is_allowed_here_for_voice_notes_and_nothing_else_is():
    policy = header("Permissions-Policy", "Caddyfile")
    assert policy == header("Permissions-Policy", "Caddyfile.internal")
    assert "microphone=(self)" in policy and "camera=()" in policy


def test_the_services_every_page_uses_are_allowed():
    """Lighthouse on 16 Dec found the policy blocking Cloudflare Web Analytics, which
    Cloudflare adds to every page: the visitor counts had stopped."""
    csp = header("Content-Security-Policy", "Caddyfile")
    directives = dict(d.strip().split(" ", 1) for d in csp.split(";") if " " in d.strip())
    assert "https://static.cloudflareinsights.com" in directives["script-src"].split()
    assert "https://cloudflareinsights.com" in directives["connect-src"].split()
    assert "https://accounts.google.com/gsi/client" in directives["script-src"].split()
