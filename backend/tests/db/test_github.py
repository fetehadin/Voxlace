"""GitHub → daily dev drafts (FR-14). A fake GitHub and a fake AI; no network."""

import hashlib
import hmac
import json
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from sqlalchemy import select, text

from app.ai.client import GenerationResult
from app.core import secrets
from app.core.config import get_settings
from app.core.db import user_session
from app.models import GitHubConnection, GitHubDigest, GitHubItem, GitHubRepo, Thread, User
from app.services import github
from app.services.github_api import GitHubError, GitHubUser
from app.services.github_scrub import scrub

LOGIN, GH_ID = "octo", 4242
# A Friday, 20:00 in Addis Ababa (UTC+3): past the 19:00 suggestion hour.
FRIDAY_EVENING = datetime(2026, 11, 20, 17, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def github_on(monkeypatch):
    cfg = get_settings()
    for name, value in {
        "github_client_id": "cid",
        "github_client_secret": "csecret",
        "github_app_id": "1",
        "github_app_slug": "voxlace-test",
        "github_app_private_key": "unused-in-tests",
        "github_webhook_secret": "whsecret",
        "ai_key_encryption_keys": secrets.new_key(),
    }.items():
        monkeypatch.setattr(cfg, name, value)


class FakeGitHub:
    def __init__(
        self, installation_owner=GH_ID, events=(), repos=None, commits=None, prs=(), readmes=None
    ):
        self.installation_owner = installation_owner
        self._events, self._repos = list(events), repos or {}
        self._commits, self._prs = commits or {}, list(prs)
        self._readmes = readmes or {}

    def exchange_code(self, code):
        if code == "bad":
            raise GitHubError(401, "bad_verification_code")
        return "gho_" + "t" * 36

    def user(self, token):
        return GitHubUser(GH_ID, LOGIN)

    def installation(self, installation_id):
        return {"account": {"id": self.installation_owner, "type": "User", "login": "x"}}

    def installation_token(self, installation_id):
        return "ghs_install"

    def installation_repos(self, token):
        return [{"id": 7, "full_name": "octo/secret-app", "private": True}]

    def languages(self, full_name, token):
        return ["Python"]

    def events(self, login, token):
        return self._events

    def repo(self, name, token):
        return self._repos[name]

    def commits(self, name, login, since, token, branch=None):
        return self._commits.get(name if branch is None else f"{name}@{branch}", [])

    def readme(self, name, token):
        return self._readmes.get(name, "")

    def commit_stats(self, name, sha, token):
        return {"files_changed": 2, "additions": 10, "deletions": 1, "deps_only": False}

    def pull_requests(self, login, since, token):
        return self._prs

    def pull(self, name, number, token):
        return next(p for p in self._prs if p["number"] == number) | {"merged": True}


class JudgeAI:
    """Judges every GitHub day worth it; writes plain drafts."""

    def __init__(self, worth=True):
        self.worth, self.purposes = worth, []

    def embed_query(self, text):
        return [1.0] + [0.0] * 767

    def generate(self, prompt, purpose="draft", temperature=0.9):
        self.purposes.append(purpose)
        if purpose == "github_judge":
            body = {"worth_posting": self.worth, "reason": "A real step.", "angle": "The new login"}
            return GenerationResult(json.dumps(body), "g", "groq", "g")
        return GenerationResult("Shipped the new login flow today.", "g", "groq", "g")


def connected(make_user, tz="Africa/Addis_Ababa"):
    user = make_user()
    with user_session(user) as s:
        s.get(User, user).timezone = tz
    github.finish_connect(user, "code", github.make_state(user, "connect"), FakeGitHub())
    return user


def add_item(user, title, kind="commit", when=None, private=False, mention=None, **extra):
    when = when or FRIDAY_EVENING - timedelta(hours=3)
    with user_session(user) as s:
        repo = github._repo(
            s, user, {"id": 99 if private else 1, "full_name": "octo/app", "private": private}
        )
        if mention is not None:
            repo.mention_ok = mention
        github._item(s, user, repo, kind, uuid.uuid4().hex, title, extra.pop("body", ""), when,
                     **extra)  # fmt: skip


# ---- stage 1 rules (no AI)


def _items(*specs):
    repo = GitHubRepo(id=uuid.uuid4(), full_name="o/r", repo_created_at=None)
    out = []
    for title, kind, state, body, deps in specs:
        out.append(GitHubItem(id=uuid.uuid4(), repo_id=repo.id, kind=kind, title=title,
                              body=body, state=state, deps_only=deps))  # fmt: skip
    return out, {repo.id: repo}


def test_noise_scores_nothing():
    items, repos = _items(
        ("Merge pull request #3 from x/y", "commit", None, "", False),
        ("wip", "commit", None, "", False),
        ("fix typo in readme", "commit", None, "", False),
        ("Revert 'oops'", "commit", None, "", False),
        ("format with ruff", "commit", None, "", False),
        ("update deps", "commit", None, "", True),
    )
    result = github.score(items, repos, get_settings().github_weights, FRIDAY_EVENING)
    assert result.points == 0 and result.kept == []


def test_signals_add_up_with_configured_weights():
    items, repos = _items(
        ("Add GitHub drafts", "pr", "merged", "x" * 120, False),
        ("Implement scoring", "commit", None, "", False),
        ("Add tests", "commit", None, "", False),
        ("Wire the webhook", "commit", None, "", False),
    )
    weights = {"merged_pr": 5, "described_pr": 2, "feature": 2, "theme": 2, "commit": 1}
    result = github.score(items, repos, weights, FRIDAY_EVENING)
    # merged 5 + described 2 + 3 feature titles (2 each, max 3) + theme 2 + 3 commits = 18
    assert result.points == 5 + 2 + 6 + 2 + 3


def test_streaks_and_first_activity_count():
    items, repos = _items(("Build the importer", "commit", None, "", False))
    w = {"milestone": 3, "streak": 3}
    assert github.score(items, repos, w, FRIDAY_EVENING, first_ever=True, streak_days=5).points == 6


def test_secrets_are_scrubbed():
    assert scrub("token ghp_" + "a" * 36 + " leaked") == "token [removed] leaked"
    fake = "api_key=" + "x" * 12  # built, so it never looks like a real key in the repo
    assert scrub(fake) == "api_key=[removed]"
    assert scrub("Add login flow (#12)") == "Add login flow (#12)"


# ---- connecting


def test_connecting_stores_the_token_sealed(make_user, owner_engine):
    user = connected(make_user)
    with owner_engine.connect() as c:
        sealed = c.scalar(text("SELECT sealed_token FROM github_connections WHERE user_id=:u"),
                          {"u": user})  # fmt: skip
    assert "gho_" not in sealed and secrets.unseal(sealed).startswith("gho_")
    assert github.status(user).login == LOGIN


def test_someone_elses_state_is_refused(make_user):
    me, other = make_user(), make_user()
    with pytest.raises(github.GitHubFlowError, match="isn't yours"):
        github.finish_connect(me, "code", github.make_state(other, "connect"), FakeGitHub())
    with pytest.raises(github.GitHubFlowError, match="expired"):
        github.finish_connect(me, "code", "not-a-state", FakeGitHub())


def test_installation_on_another_account_is_refused(make_user):
    user = connected(make_user)
    state = github.make_state(user, "install")
    with pytest.raises(github.GitHubFlowError) as e:
        github.finish_install(user, 55, state, FakeGitHub(installation_owner=999))
    assert e.value.code == "not_your_installation"
    github.finish_install(user, 55, state, FakeGitHub())
    st = github.status(user)
    assert st.private_repos
    assert [(r.full_name, r.private, r.mention_ok) for r in st.repos] == [
        ("octo/secret-app", True, False)  # private repos start as not OK to mention
    ]


# ---- collecting


def _signed(payload: dict) -> tuple[bytes, str]:
    body = json.dumps(payload).encode()
    return body, "sha256=" + hmac.new(b"whsecret", body, hashlib.sha256).hexdigest()


def test_webhook_signature_is_checked():
    body, sig = _signed({"a": 1})
    assert github.verify_signature(body, sig)
    assert not github.verify_signature(body + b" ", sig)
    assert not github.verify_signature(body, None)


def test_a_push_keeps_only_the_users_own_commits(make_user):
    user = connected(make_user)
    github.finish_install(user, 77, github.make_state(user, "install"), FakeGitHub())
    payload = {
        "installation": {"id": 77},
        "repository": {"id": 7, "full_name": "octo/secret-app", "private": True},
        "commits": [
            {"id": "a1", "message": "Add billing page\n\nkey=supersecret123", "timestamp":
             "2026-11-20T10:00:00Z", "author": {"username": LOGIN}, "modified": ["app.py"]},
            {"id": "b2", "message": "Someone else's work", "timestamp": "2026-11-20T11:00:00Z",
             "author": {"username": "teammate"}},
        ],
    }  # fmt: skip
    assert github.handle_webhook("push", payload) == 1
    with user_session(user) as s:
        item = s.scalars(select(GitHubItem)).one()
    assert item.title == "Add billing page" and "supersecret" not in item.body
    assert github.handle_webhook("push", payload | {"installation": {"id": 123456}}) == 0


def test_daily_sync_reads_public_repos_only(make_user):
    user = connected(make_user)
    since = (FRIDAY_EVENING - timedelta(hours=2)).isoformat()
    api = FakeGitHub(
        events=[
            {"type": "PushEvent", "repo": {"name": "octo/app"}, "created_at": since},
            {"type": "PushEvent", "repo": {"name": "octo/private"}, "created_at": since},
        ],
        repos={
            "octo/app": {"id": 1, "full_name": "octo/app", "private": False},
            "octo/private": {"id": 2, "full_name": "octo/private", "private": True},
        },
        commits={"octo/app": [{"sha": "c1", "commit": {"message": "Add search",
                                                       "author": {"date": since}}}]},
        prs=[{"number": 5, "title": "Search page", "body": "", "user": {"login": LOGIN},
              "repository_url": "https://api.github.com/repos/octo/app", "state": "closed",
              "merged_at": since}],
    )  # fmt: skip
    assert github.sync_public(user, api, FRIDAY_EVENING) == 2
    st = github.status(user)
    assert [r.full_name for r in st.repos] == ["octo/app"]


# ---- dates: what happened when, never "last touched"


def _pr(number, created, updated, closed=None, merged=None):
    def iso(d):
        return d.isoformat() if d else None

    return {
        "number": number,
        "title": f"PR {number}",
        "body": "",
        "user": {"login": LOGIN},
        "repository_url": "https://api.github.com/repos/octo/app",
        "state": "closed" if closed or merged else "open",
        "created_at": iso(created),
        "updated_at": iso(updated),
        "closed_at": iso(closed),
        "merged_at": iso(merged),
    }


def _saved(user):
    with user_session(user) as s:
        return {i.external_id: (i.state, i.happened_at) for i in s.scalars(select(GitHubItem))}


def test_a_pr_is_dated_by_what_happened_not_by_its_last_touch(make_user):
    user = connected(make_user)
    month_ago, yesterday = FRIDAY_EVENING - timedelta(days=35), FRIDAY_EVENING - timedelta(days=1)
    with user_session(user) as s:
        repo = github._repo(s, user, {"id": 1, "full_name": "octo/app", "private": False})
        # Opened a month ago; a bot commented yesterday (updated_at moved).
        github._save_pr(s, user, repo, _pr(1, month_ago, yesterday))
        # Opened a month ago, closed without merging yesterday.
        github._save_pr(s, user, repo, _pr(2, month_ago, yesterday, closed=yesterday))
        # Merged a month ago, a label added yesterday.
        github._save_pr(s, user, repo, _pr(3, month_ago, yesterday, merged=month_ago))
    saved = _saved(user)
    assert saved["1"] == ("opened", month_ago)
    assert saved["2"] == ("closed", yesterday)
    assert saved["3"] == ("merged", month_ago)


def test_an_old_pr_touched_today_is_not_todays_news(make_user):
    user = connected(make_user)
    month_ago, today = FRIDAY_EVENING - timedelta(days=35), FRIDAY_EVENING - timedelta(hours=2)
    old = _pr(9, month_ago, today) | {"body": "x" * 100}
    api = FakeGitHub(repos={"octo/app": {"id": 1, "full_name": "octo/app", "private": False}},
                     prs=[old])  # fmt: skip
    api.pull = lambda name, number, token: old  # still open: not merged
    github.sync_public(user, api, FRIDAY_EVENING)
    digest = github.run_digest(user, FRIDAY_EVENING, JudgeAI())
    assert digest.status == "nothing" and digest.item_ids == []


def test_the_ai_sees_the_date_of_every_item(make_user):
    user = connected(make_user)
    tuesday = datetime(2026, 11, 17, 9, 0, tzinfo=UTC)
    add_item(user, "Add search", kind="pr", state="merged", when=tuesday)
    with user_session(user) as s:
        items = list(s.scalars(select(GitHubItem)))
        repos = {r.id: r for r in s.scalars(select(GitHubRepo))}
        lines = github.describe_items(items, repos, github._zone(s, user))
    assert lines == ['Merged a pull request in app on Tue 17 Nov: "Add search"']


def test_posting_an_old_day_anyway_never_calls_it_today(make_user):
    user = connected(make_user)
    thursday = FRIDAY_EVENING - timedelta(days=1)
    add_item(user, "Small tweak to a helper", when=thursday - timedelta(hours=3))
    quiet = github.run_digest(user, thursday, JudgeAI())
    assert quiet.status == "nothing" and quiet.item_ids
    ai = RecordingAI()
    github.post_anyway(user, quiet.id, ai, now=FRIDAY_EVENING)
    checkin = ai.prompts[0]
    assert "Today on GitHub" not in checkin and "On GitHub on Thu 19 Nov" in checkin


class RecordingAI(JudgeAI):
    def __init__(self):
        super().__init__()
        self.prompts = []

    def generate(self, prompt, purpose="draft", temperature=0.9):
        self.prompts.append(prompt)
        return super().generate(prompt, purpose, temperature)


# ---- the evening digest


def test_a_quiet_day_says_so_without_calling_the_ai(make_user):
    user = connected(make_user)
    add_item(user, "fix typo")
    ai = JudgeAI()
    digest = github.run_digest(user, FRIDAY_EVENING - timedelta(days=1), ai)  # a Thursday
    assert digest.status == "nothing" and "Nothing worth posting today" in digest.reason
    assert ai.purposes == []  # stage 1 stopped it: no quota spent


def test_a_good_day_becomes_suggested_drafts_in_its_own_thread(make_user):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged", body="x" * 100)
    ai = JudgeAI()
    digest = github.run_digest(user, FRIDAY_EVENING, ai)
    assert digest.status == "suggested" and digest.angle == "The new login"
    assert ai.purposes[0] == "github_judge" and "draft" in ai.purposes
    with user_session(user) as s:
        thread = s.get(Thread, digest.thread_id)
        assert thread.title == "Suggested from your GitHub"
    based_on = github.status(user).digests[0][1]
    assert based_on == ['Merged a pull request in app on Fri 20 Nov: "Add the new login flow"']
    assert github.run_digest(user, FRIDAY_EVENING + timedelta(minutes=30), ai) is None  # once


def test_nothing_before_the_users_evening(make_user):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged")
    assert github.run_digest(user, datetime(2026, 11, 20, 12, 0, tzinfo=UTC)) is None


def test_private_repos_stay_out_until_the_user_allows_them(make_user):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged", private=True)
    assert github.run_digest(user, FRIDAY_EVENING, JudgeAI()).status == "nothing"


def test_post_anyway_and_discards_are_counted(make_user):
    user = connected(make_user)
    add_item(user, "Small tweak to a helper", when=FRIDAY_EVENING - timedelta(days=1, hours=3))
    digest = github.run_digest(user, FRIDAY_EVENING - timedelta(days=1), JudgeAI())
    assert digest.status == "nothing"
    after = github.post_anyway(user, digest.id, JudgeAI())
    assert after.status == "suggested" and after.thread_id
    from app.services import library

    with user_session(user) as s:
        draft_id = s.scalar(text("SELECT id FROM drafts WHERE thread_id = :t LIMIT 1"),
                            {"t": after.thread_id})  # fmt: skip
    library.update(user, draft_id, {"status": "discarded"})
    with user_session(user) as s:
        assert s.get(GitHubDigest, digest.id).discarded == 1


def test_friday_recaps_a_week_of_small_wins(make_user):
    user = connected(make_user)
    for d in range(4):  # small days, each below the daily bar
        add_item(user, f"Add step {d}", when=FRIDAY_EVENING - timedelta(days=d + 1))
    with user_session(user) as s:
        s.get(GitHubConnection, user).frequency = "daily"
    digest = github.run_digest(user, FRIDAY_EVENING, JudgeAI())
    assert digest.kind == "weekly" and digest.status == "suggested"


def test_disconnect_removes_everything_and_others_never_see_it(make_user, owner_engine):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged")
    github.run_digest(user, FRIDAY_EVENING, JudgeAI())
    other = make_user()
    with user_session(other) as s:
        assert s.scalars(select(GitHubItem)).all() == []
        assert s.scalars(select(GitHubConnection)).all() == []
    assert github.disconnect(user)
    with owner_engine.connect() as c:
        for table in ("github_connections", "github_repos", "github_items", "github_digests"):
            assert (
                c.scalar(text(f"SELECT count(*) FROM {table} WHERE user_id=:u"), {"u": user}) == 0
            )


# ---- recent days, offered when a check-in is thin (FR-59)


def test_recent_days_are_newest_first_without_noise_or_hidden_repos(make_user):
    user = connected(make_user)
    tuesday = datetime(2026, 11, 17, 9, 0, tzinfo=UTC)
    thursday = datetime(2026, 11, 19, 9, 0, tzinfo=UTC)
    add_item(user, "Add search", kind="pr", state="merged", when=tuesday)
    add_item(user, "Add the login flow", kind="pr", state="opened", when=thursday)
    add_item(user, "fix typo", when=thursday)  # noise
    add_item(user, "Secret thing", when=thursday, private=True)  # not OK to mention
    add_item(user, "Long ago", kind="pr", state="merged", when=tuesday - timedelta(days=30))
    days = github.recent_days(user, FRIDAY_EVENING)
    assert [d for d, _ in days] == [date(2026, 11, 19), date(2026, 11, 17)]
    assert days[0][1] == ['Opened a pull request in app on Thu 19 Nov: "Add the login flow"']


# ---- reading commit messages and READMEs correctly


class PromptAI(JudgeAI):
    """JudgeAI that keeps every prompt it was sent."""

    def __init__(self):
        super().__init__()
        self.prompts = []

    def generate(self, prompt, purpose="draft", temperature=0.9):
        self.prompts.append((purpose, prompt))
        return super().generate(prompt, purpose, temperature)


def test_a_commit_message_is_split_into_subject_and_body_without_trailers():
    message = (
        "feat(auth): add magic links\r\n\r\nUsers sign in from an email link; no passwords.\r\n"
        "\r\nCo-authored-by: Someone <a@b.c>\r\nSigned-off-by: Octo <o@c.to>"
    )
    title, body = github._split(message)
    assert title == "feat(auth): add magic links"
    assert body == "Users sign in from an email link; no passwords."


def test_the_ai_reads_what_the_author_wrote_under_the_title(make_user):
    user = connected(make_user)
    body = "<!-- template -->\nTeachers sign in with a code from their school.\n- [ ]"
    add_item(user, "Add the new login flow", kind="pr", state="merged", body=body)
    ai = PromptAI()
    github.run_digest(user, FRIDAY_EVENING, ai)
    judge_prompt = next(p for purpose, p in ai.prompts if purpose == "github_judge")
    assert "Details: Teachers sign in with a code from their school." in judge_prompt
    assert "template" not in judge_prompt and "[ ]" not in judge_prompt
    # What the user sees as "based on" stays one short line per item.
    based_on = github.status(user).digests[0][1]
    assert based_on == ['Merged a pull request in app on Fri 20 Nov: "Add the new login flow"']


def test_commits_on_a_pushed_feature_branch_are_read_once(make_user):
    user = connected(make_user)
    since = (FRIDAY_EVENING - timedelta(hours=2)).isoformat()

    def commit(sha, message):
        return {"sha": sha, "commit": {"message": message, "author": {"date": since}}}

    api = FakeGitHub(
        events=[{"type": "PushEvent", "repo": {"name": "octo/app"}, "created_at": since,
                 "payload": {"ref": "refs/heads/feat/search"}}],
        repos={"octo/app": {"id": 1, "full_name": "octo/app", "private": False,
                            "default_branch": "main"}},
        commits={"octo/app": [commit("c1", "Fix the footer")],
                 "octo/app@feat/search": [commit("c1", "Fix the footer"),
                                          commit("c2", "Add search")]},
    )  # fmt: skip
    assert github.sync_public(user, api, FRIDAY_EVENING) == 2
    with user_session(user) as s:
        assert sorted(i.title for i in s.scalars(select(GitHubItem))) == [
            "Add search", "Fix the footer",
        ]  # fmt: skip


def test_a_pushed_commit_without_a_linked_account_counts_when_the_user_pushed_it(make_user):
    user = connected(make_user)
    github.finish_install(user, 77, github.make_state(user, "install"), FakeGitHub())
    payload = {
        "installation": {"id": 77},
        "sender": {"login": LOGIN},
        "repository": {"id": 7, "full_name": "octo/secret-app", "private": True},
        "commits": [{"id": "a1", "message": "Add billing page", "timestamp":
                     "2026-11-20T10:00:00Z", "author": {"name": "Octo", "email": "o@work"}}],
    }  # fmt: skip
    assert github.handle_webhook("push", payload) == 1
    # Pushed by a teammate: still not theirs.
    other = payload | {"sender": {"login": "teammate"}}
    other["commits"] = [dict(payload["commits"][0], id="b2")]
    assert github.handle_webhook("push", other) == 0


def test_a_readme_is_cleaned_to_what_the_project_is():
    raw = (
        "# Voxlace\n[![CI](https://x/badge.svg)](https://x)\n\n"
        "Voxlace drafts posts in [your own voice](https://voxlace.com).\n\n"
        "## Install\n```bash\nnpm install\n```\n$ make dev\n| a | b |\n|---|---|\n"
        "token=" + "z" * 20 + "\n"
    )
    clean = github.clean_readme(raw)
    assert clean.startswith("Voxlace\nVoxlace drafts posts in your own voice.")
    assert "badge" not in clean and "npm install" not in clean and "make dev" not in clean
    assert "| a |" not in clean and "z" * 20 not in clean


def test_the_readme_gives_drafts_background_and_is_read_about_weekly(make_user):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged", body="x" * 100)
    api = FakeGitHub(readmes={"octo/app": "# App\nA homework tracker for teachers."})
    reads = []
    real = api.readme
    api.readme = lambda name, token: reads.append(name) or real(name, token)
    assert github.refresh_readmes(user, api, FRIDAY_EVENING) == 1
    assert github.refresh_readmes(user, api, FRIDAY_EVENING + timedelta(days=1)) == 0
    assert reads == ["octo/app"]
    ai = PromptAI()
    digest = github.run_digest(user, FRIDAY_EVENING, ai)
    assert digest.status == "suggested"
    for purpose, prompt in ai.prompts:
        assert "app: App A homework tracker for teachers." in prompt, purpose


def test_a_private_repo_readme_is_never_read_until_it_may_be_mentioned(make_user):
    user = connected(make_user)
    add_item(user, "Add billing", private=True)
    api = FakeGitHub(readmes={"octo/app": "Secret plans."})
    assert github.refresh_readmes(user, api, FRIDAY_EVENING) == 0


def test_a_readme_that_cant_be_read_never_stops_the_digest(make_user):
    user = connected(make_user)
    add_item(user, "Add the new login flow", kind="pr", state="merged", body="x" * 100)
    api = FakeGitHub()

    def down(name, token):
        raise GitHubError(502, "bad gateway")

    api.readme = down
    assert github.refresh_readmes(user, api, FRIDAY_EVENING) == 0
    assert github.run_digest(user, FRIDAY_EVENING, JudgeAI()).status == "suggested"
