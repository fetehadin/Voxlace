"""Links the AI writes are opened before anyone sees them (FR-61). A dead one is removed and
the chat says so. Only public addresses are opened (the same check as portfolio pages), with
a short timeout; a page that refuses robots (401, 403, 429) still counts as alive."""

import re
from urllib.parse import urljoin

import httpx

from app.services.uploads import UploadError, _pinned, check_url

URL = re.compile(r"https?://[^\s<>\"'`]+")
TRAILING = ".,;:!?)]}»”’"
DEAD = {404, 410}
TIMEOUT = 6.0
MAX_REDIRECTS = 4


def urls(text: str) -> list[str]:
    return list(dict.fromkeys(m.group(0).rstrip(TRAILING) for m in URL.finditer(text)))


def alive(url: str, client: httpx.Client) -> bool:
    try:
        current = check_url(url)
        for _ in range(MAX_REDIRECTS + 1):
            target, headers, extensions = _pinned(current)
            request = client.build_request("GET", target, headers=headers, extensions=extensions)
            resp = client.send(request, stream=True)
            try:
                if resp.is_redirect:
                    current = check_url(urljoin(current, resp.headers.get("location", "")))
                    continue
                return resp.status_code not in DEAD and resp.status_code < 500
            finally:
                resp.close()
        return False
    except (UploadError, httpx.HTTPError):
        return False


def remove_dead(text: str, client: httpx.Client | None = None) -> tuple[str, list[str]]:
    """The text without links that don't open, and the links removed."""
    found = urls(text)
    if not found:
        return text, []
    own = client is None
    client = client or httpx.Client(timeout=TIMEOUT, follow_redirects=False, trust_env=False)
    try:
        dead = [u for u in found if not alive(u, client)]
    finally:
        if own:
            client.close()
    for u in dead:
        text = text.replace(u, "")
    text = re.sub(r"[ \t]+\n", "\n", re.sub(r"[ \t]{2,}", " ", text))
    text = re.sub(r"\(\s*\)|:\s*$", "", text, flags=re.M).strip()
    return text, dead
