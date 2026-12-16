# API Contract — Voxlace V1

The agreement between the backend and the frontend. **Change this file in the same pull request as the code.** Once the backend runs, FastAPI also serves live docs at `/docs`.

- Base URL (local): `http://localhost:8000/api/v1`
- Auth: `Authorization: Bearer <Supabase access token>` on every route except `/health`. Locally, with no login configured (`APP_ENV=development` and no `SUPABASE_URL` / `SUPABASE_JWT_SECRET`), a request without a token is the dev user; never in production.
- Live docs: run the backend and open <http://localhost:8000/docs> to try every endpoint in the browser.
- Times: ISO 8601 in UTC (`2026-10-14T06:30:00Z`). The frontend converts to local time.
- Platforms: `"x" | "linkedin" | "telegram"`.

## Error shape

Every error returns the same body:

```json
{ "error": { "code": "invalid_file", "message": "A sentence the user can act on." } }
```

Validation errors (422) also list the fields:

```json
{ "error": { "code": "validation_error", "message": "Some fields are missing or invalid.", "fields": [ { "field": "topic", "problem": "Field required" } ] } }
```

| Status | `code` |
|---|---|
| 400 | `invalid_file`, `unsupported_platform`, `missing_topic`, `no_posts`, `invalid_cursor`, `invalid_invite` |
| 401 | `not_logged_in`: no token, or it's expired, forged or not for a logged-in user |
| 403 | `invite_required` (logged in, but not admitted yet), `privacy_required` (`POST /imports`, `POST /uploads/resume` or `POST /uploads/portfolio` before accepting the notice) |
| 404 | `not_found`: also for another user's data (never reveal it exists) |
| 422 | `validation_error` (with `fields`) |
| 429 | `rate_limited`, `daily_limit_reached` (from Phase 6) |
| 500 | `internal_error` |
| 503 | `ai_unavailable`: the user's input is in their own request, nothing is lost |

All ids are UUIDs.

---

## Phase 1 — core voice loop (built)

### `GET /health`

```json
{ "api": "ok", "db": "ok" }
```

`db` is `"error"` when the database is unreachable; the endpoint itself still answers.

### `POST /imports` → `201`

`multipart/form-data` with `platform` and `file` (at most 64 MB). The file is parsed in memory and never stored.

| `platform` | `file` |
|---|---|
| `telegram` | A Telegram Desktop single-channel `result.json` |
| `x` | The X archive ZIP as downloaded (only `data/tweets*.js`, `data/note-tweet.js` and the account id in `data/account.js` are read), or a bare `tweets.js` |
| `linkedin` | The LinkedIn export ZIP (only `Shares.csv` is read) or `Shares.csv` on its own. An export without `Shares.csv` is refused with how to request the right one |

```json
{
  "id": "0f8c2a6e-5c1b-4b8e-9a51-3c2f1d7e9b10",
  "platform": "telegram",
  "status": "embedding",
  "parsed": 412,
  "skipped": { "service": 21, "forwarded": 135, "empty": 50, "too_short": 54, "link_only": 32, "excluded_topic": 4, "already_imported": 0 },
  "embedded": 0,
  "waiting": 412
}
```

- `parsed`: the user's own posts found in the file.
- `skipped`: a count per reason. Keys appear only when non-zero: `service`, `forwarded`, `empty`, `too_short`, `link_only`, `excluded_topic`, `duplicate`, `invalid`, `already_imported`, and for X `reply` (to other people; your own threads are kept) and `repost`.
- `premium_hint` (X only, in the upload response): `true` when the archive has a post over 280 from the last 90 days, which only Premium accounts can make (OPEN_QUESTIONS Q31). `null` otherwise and on `GET /imports/{id}`.
- Embedding starts in the background, best posts first, about 100 a minute on the free tier.

### `GET /imports/{id}`

Same shape. `status` moves `embedding → done`; `embedded` counts up and `waiting` counts down. Calling it also resumes embedding if the server restarted in between.

### `GET /posts?platform=telegram&q=…&show=all&limit=50&cursor=…`

Newest first. `q` finds posts containing those words (case-insensitive; `%` and `_` are literal). `show` is `all` (default), `pinned` or `excluded`. `limit` 1–200 (default 50). Pass `next_cursor` back as `cursor` for the next page; it is `null` on the last page.

```json
{
  "items": [
    { "id": "6d1e…", "platform": "telegram", "text": "Shipped the parser today…", "posted_at": "2026-09-02T14:10:00Z", "likes": 12, "pinned": false, "excluded": false, "embedded": true }
  ],
  "next_cursor": "MjAyNi0wOS0wMlQxNDoxMDowMCswMDowMHw2ZDFl…"
}
```

### `PATCH /posts/{id}`

FR-25: pin a post (always used as an example) or exclude it (never used). Send either field; setting one to `true` clears the other.

```json
{ "pinned": true }
```

Returns the post in `GET /posts`'s item shape. Another user's post is `404`.

### `POST /drafts/generate` → `201`

(19 Nov 2026) Also takes an optional `hook_type` (FR-41) and returns `notices: [string]` (FR-49).

```jsonc
// request; checkin_id arrives with check-ins in Phase 4
{ "platform": "telegram", "topic": "Finished the Telegram importer", "checkin_id": null }
```

```jsonc
// response
{
  "id": "a3b9…",
  "platform": "telegram",
  "status": "draft",
  "text": "6/10 — #10DaysGrind | STATUS REPORT 🪖 …",
  "length": { "count": 305, "limit": 4096, "over": false },
  "model": "gemini-3.8-flash",   // the model version that actually wrote it
  "examples_used": 8,
  "created_at": "2026-10-19T06:30:00Z"
}
```

`length.count` uses the platform's rule (X: links 23, most emoji 2). Errors: `missing_topic`, `no_posts` (no posts and no inspiration pool for the platform), `409 posts_learning` (posts are imported but none is embedded yet, so a draft now would ignore their voice), `ai_unavailable`. With fewer than 20 usable posts on the platform, the prompt adds the shared inspiration pool (`exemplar_posts`, structure only), so drafting works before any import; `examples_used` counts only the user's own posts. The pool's posts are templates whose specifics are `[slots]`, so they add no facts.

### `GET /drafts/{id}/prompt`

The exact prompt behind the draft's first version.

```json
{ "prompt": "…the exact text sent…", "model": "gemini-flash-latest", "model_version": "gemini-3.8-flash", "provider": "google" }
```

---

## Phase 2 — accounts (built)

Login itself happens in the browser with Supabase; the API only verifies the token (signature, expiry, audience `authenticated`, issuer). The user id is the token's `sub`. A person must be **admitted** before any other route works. Since 5 Nov 2026 everyone who logs in is admitted (FR-28). With `INVITE_ONLY=true` it takes an invite code or an email in `ALLOWED_EMAILS`. Without logging in, only `GET /health` and guest mode (below) work.

### `GET /me`

Works for any valid token, admitted or not.

```json
{ "id": "6f1c…", "email": "sam@example.com", "admitted": true, "privacy_accepted": false, "timezone": "UTC", "admin_role": null }
```

`admin_role` is `"admin"`, `"super"` or `null` (FR-57): it shows the Admin page. `suspended_until` is set while a super admin has suspended the account (year 9999 = until lifted); the app then shows only "Your account is suspended".

### `POST /me/invite`

```json
{ "code": "VX-2F7DBD-7FD349" }
```

Returns the same shape as `GET /me`. Codes are case-insensitive and work once; a code made for one email works only for that email. Error: `400 invalid_invite`. Admins create codes with `python -m app.dev invite [--email sam@example.com]`.

### `POST /contact` (no login)

The homepage's and legal pages' Contact (11 Dec 2026). `{"email": "you@example.com", "message": "…", "name"?: "…"}` → `202 {"sent": true}`: the message is emailed to the support inbox through Resend, with the visitor's address as Reply-To, so a reply goes straight back to them. The text is never stored or logged. `email` must look like an address (`400 invalid_email`); `message` 1–4000 characters (`400 missing_text`); `name` up to 100. At most 5 messages per visitor an hour and 200 in all a day: `429 contact_limit`. Not set up (no `RESEND_API_KEY`) or Resend refused: `503 contact_unavailable`, and the page offers to copy the support address instead.

### Guest mode (FR-47)

No login needed. Nothing of the guest's is stored: the API writes only a counter per UTC day and per hashed IP address (an IPv6 address counts by its /64 block, one home or phone). The address comes from the edge Worker's `X-Voxlace-Client-IP` header, trusted only when `X-Voxlace-Edge` matches the server's `EDGE_SECRET`; otherwise it's the address that reached the API. Limits: `GUEST_DAILY_DRAFTS` per visitor (default 12) and `GUEST_DAILY_TOTAL` for all guests (default 300). Each platform drafted and each revision counts 1. Past either one: `429 guest_limit`. Without `GUEST_SIGNING_KEY` in production: `503 guest_off`.

#### `POST /guest/drafts`

```json
{ "topic": "Shipped the login fix today", "platforms": ["x", "linkedin"] }
```

`200`:

```json
{
  "drafts": [{ "platform": "x", "text": "…", "length": { "count": 163, "limit": 280, "over": false }, "receipt": "eyJ….9f2c…" }],
  "failures": [{ "platform": "linkedin", "code": "ai_unavailable", "message": "The AI service is busy right now. Try again in a minute." }]
}
```

Guests have no posts, so drafts take their shape from the shared inspiration pool (FR-5) and their facts only from `topic` (rule 10). The `receipt` is the draft, its exact prompt and model, signed by the server (HMAC-SHA256). Keep it in the browser; it's valid for 30 days. Errors: `422` (empty topic, no or unknown platform), `400 topic_too_long`, `429 guest_limit`.

The server writes a request's platforms one after another. The `/try` page therefore sends **one request per platform, at the same time** (16 Dec 2026), so each draft shows as soon as it's ready; the daily guest limit counts drafts, not requests, so this costs the same. No contract change: the endpoint still takes any list of platforms.

#### `POST /guest/revise`

`{"receipt": "…", "instruction": "Shorter"}` → `200 {"draft": {…same shape, new receipt…}, "question": null}`, or `{"draft": null, "question": "Which day did it ship?"}` when it needs a fact the guest didn't give. Errors: `400 invalid_receipt`, `429 guest_limit`, `503 ai_unavailable`.

#### `POST /threads/claim` (logged in)

`{"receipts": ["…", "…"]}` (1–6) → `201` with `GET /threads/{id}`'s shape: one new chat whose check-in is the guest's topic, with one draft per receipt (status `draft`), each with its prompt log. If any receipt was changed or is too old, nothing is saved: `400 invalid_receipt`. Saving the same receipts again into the same account returns the chat they were saved in (no second copy); a receipt already saved in another account: `400 invalid_receipt`. The account's daily limit (FR-30) applies: `429 daily_limit`, and the browser keeps the drafts to try again.

### `POST /me/privacy-accept`

Records that the user accepted the privacy notice (FR-37) and returns `GET /me`'s shape. Until then `POST /imports` and both upload endpoints answer `403 privacy_required`.

---

## Phase 3 — profile (built)

### `GET /profile`

Everything the user told Voxlace (FR-17, FR-18, FR-24, FR-33, FR-44). Created with defaults on first read.

```json
{
  "role": "Backend developer", "stack": "Python, FastAPI", "current_projects": "Voxlace",
  "focus": "", "goal": "", "topics": "Python, AI", "audience": "Ethiopian devs on Telegram",
  "avoid_list": "", "voice_words": "", "links": "", "discipline": "", "usual_hours": "",
  "language": "auto",
  "audiences": ["developers", "Founders"],
  "excluded_hashtags": ["#family", "#me"],
  "summary_card": "I build Voxlace…",
  "summary_updated_at": "2026-10-21T16:00:00Z",
  "post_window_start": "08:00:00",
  "post_window_end": "22:00:00",
  "seniority": "Mid-level", "facts": "Voxlace has 40 beta users", "emoji_habit": "", "hashtag_habit": "",
  "portfolio_url": "https://me.dev",
  "projects": [{"name": "Voxlace", "line": "drafts posts in your voice", "link": "", "status": "building"}]
}
```

- `facts`: things the user is happy for drafts to state (numbers, results, dates). They go into the summary card like every other answer (FR-19).
- `projects`: up to 20, each `{name, line, link, status}` (`status`: `idea`, `building`, `live`, `paused` or `done`, finished work; only `name` is required). A list, so the chat can ask which project (FR-40).
- `audiences` (FR-16, FR-33; 3 Dec 2026): who reads them, asked once for every platform. Chips (`developers`, `designers`, `founders`, `marketers`, `students`, `teachers`, `health_workers`) or their own words; up to 10, each 1–40 characters. `PUT` trims them and keeps each once (case aside). Each answer picks the audience curve that shapes the best hours (a chip, else a keyword such as "engineer", else general); several are averaged. Drafts use them too: up to five, named in the prompt's "Who is writing" (FR-33).
- `language`: `"auto"` writes in the same language mix as the user's posts; any other value adds "Write the post in <language>." to the prompt.
- `excluded_hashtags`: the user's list (lower-case, with `#`), used by every import. The default list until the user edits it.
- `summary_card`: allowed facts for every draft, next to the day's topic (FR-19). Empty means the prompt is exactly as before.

**Profession, audience and goal (FR-17, FR-41; 19 Nov 2026):** `discipline` is the user's profession (the form calls it "Profession"; existing empty values became `"developer"`). `audience_kind` is one of `""`, `peers`, `clients`, `employers`, `public`; `main_goal` one of `""`, `teach`, `sell`, `hire`, `network`, `announce`. Both are in `GET` and `PUT /profile`. Drafts use them to pick shape examples and to write in that field's words. Several professions are saved comma-separated (`"student, developer"`; FR-53) and drafts read them as "student and developer". `portfolio_url` and project `link`s are saved as full addresses: `me.dev` becomes `https://me.dev`.

### `PUT /profile`

Send only the fields that change (same names as above, except `summary_updated_at`). Strings are trimmed and hashtags normalised. Editing `summary_card` sets `summary_updated_at`. Returns `GET /profile`'s shape. `post_window_start`/`post_window_end` are the hours the user can post, on their own clock (a window may cross midnight, e.g. 20:00–02:00); the same start and end → `400 empty_window`.

### `POST /profile/summary`

The AI writes a ~150-word first-person card **only from the user's answers**, their projects (with status) and the resume and portfolio text they marked reviewed (see Uploads below). Posts are not used (FR-18, since 5 Dec 2026). If the card names something the answers don't, the AI rewrites it once; names still left come back in `unknown_names` for the user to check. It saves the card and returns `GET /profile`'s shape plus `unknown_names` (a list, usually empty). The user can edit it with `PUT`. Error: `503 ai_unavailable` (answers are kept).

### Uploads: resume and portfolio (FR-20, FR-21, NFR-11, NFR-12)

Text from a resume or a public portfolio page, used only for the summary card. The file or page itself is never kept. Emails, phone numbers and street-address lines are removed **before** anything is saved. Only text the user marked reviewed reaches the AI. Both uploads need the privacy notice accepted (`403 privacy_required`, FR-37).

```json
{
  "id": "uuid", "kind": "resume", "source": "cv.pdf",
  "text": "Backend developer…", "removed": {"emails": 1, "phones": 2},
  "reviewed": false, "created_at": "2026-10-31T10:00:00Z", "updated_at": "2026-10-31T10:00:00Z"
}
```

- `POST /uploads/resume`: multipart `file`, a PDF or DOCX up to 5 MB → `201` and the upload. Errors: `400 invalid_file` (wrong type, too large, unreadable or password-protected) and `400 no_text` (a scanned PDF, or no text left).
- `POST /uploads/portfolio`: `{"url": "https://me.dev"}` → `201`. `me.dev` and `www.me.dev` work too: an address without a scheme gets `https://`. Reading the same page again (ignoring the scheme, `www.` and a trailing slash) replaces the old copy. Only `http`/`https` on ports 80 and 443, where the name resolves to public addresses only. Every redirect is checked again (at most 3), with a 10-second timeout and a 2 MB limit. The server connects to the address it checked, so a name can't switch to a private address between check and fetch. The whole fetch stops after 15 seconds. Errors: `400 invalid_url` (localhost, private networks or a bad address) and `400 fetch_failed` (unreachable, slow, not a web page, too large, or a non-200 answer).
- `GET /uploads` → `{"items": [upload, …]}`, newest first.
- `PATCH /uploads/{id}`: `{"text"?: "…", "reviewed"?: true}`. Edited text is cleaned again, so a pasted phone number is still removed, and the counts in `removed` add up. Blank `text` → `400 missing_text`.
- `DELETE /uploads/{id}` → `204`.
- Un-reviewing or deleting doesn't change a summary card that was already written. The user rewrites the card to take the text out.
- Someone else's upload → `404 not_found`.

---

## Phase 3 — platforms and voice (built)

### `GET /platforms/{platform}`

One Profile tab per platform (FR-22): its rules, the user's voice card and stats, and settings. `platform` is `telegram`, `x` or `linkedin` (anything else → 422).

```json
{
  "platform": "x",
  "rules": { "char_limit": 280, "counting_rule": "x_weighted", "tone_notes": "…", "structure_notes": "…" },
  "effective_limit": 25000,
  "stats": {
    "post_count": 72, "thin": false, "median_length": 210, "median_lines": 3,
    "emoji_share": 0.4, "hashtag_share": 0.1, "link_share": 0.3, "question_share": 0.2,
    "ethiopic_share": 0.05, "top_hashtags": ["#python"]
  },
  "voice_card": "- Opens with a one-line hook…",
  "voice_card_updated_at": "2026-10-22T09:00:00Z",
  "x_premium": true,
  "premium_source": "export",
  "timing": "international",
  "timing_auto": true,
  "regions": [],
  "channel": null
}
```

- `stats` are measured from the user's own, not-excluded posts on this platform each time. Shares are 0–1. `thin` is true under 20 posts (FR-5): show a warning.
- `effective_limit` is what drafts are checked against: 25,000 for X with Premium, otherwise `rules.char_limit` (Q31). Prompts still ask for the short limit.
- `timing` (FR-16): `international` (the platform's readers worldwide) or `local` (the user's own time zone). `timing_auto` is true while the app decides: `local` when at least half of the user's posts on this platform are in a local script such as Amharic (imports, else the last 20 drafts, at least 5), else `international`. It turns false once the user picks one.
- `regions`: the region chips that narrow international timing, in this order: `americas`, `europe_west_africa`, `east_africa_middle_east`, `south_asia`, `east_asia_oceania`. `[]` = worldwide.
- `audience_places`, `audience_profession`, `goal` and `posts_per_week` were removed on 3 Dec 2026 with the Timing tab (FR-16). Who reads you is now `audiences` on the profile, asked once. The columns stay in the database and in the account export; a request that still sends them is not refused, the fields are ignored.
- `x_premium` / `premium_source`: X only. `null` = unknown. An X import with a recent post over 280 sets it to `true` with source `export`, unless the user already answered.

### `PUT /platforms/{platform}/voice-card`

`{"voice_card": "…"}` (max 3,000 characters). The user's hand edit. Returns `GET`'s shape.

### `POST /platforms/{platform}/voice-card`

The AI (re)writes the card from the stats and a sample of the user's posts (style only, no facts). Lines the user wrote or changed by hand are kept word for word (FR-26). Returns `GET`'s shape. Errors: `400 no_posts`, `503 ai_unavailable`.

When a card exists, drafts for that platform add it before the example posts. An empty card leaves the prompt unchanged.

### `PUT /platforms/{platform}/settings`

Send only what changes; returns `GET`'s shape.

| Field | Rule |
|---|---|
| `x_premium` | X only (`400 not_supported` otherwise). The user's answer always wins over the export's guess (Q31). |
| `timing_mode` | `international` or `local`: the user's choice, kept for good. `auto` (or `null`) hands it back to the app. |
| `regions` | Up to 5 region chips (see above); each kept once, in the chips' order. Anything else → `422`. `[]` or `null` = worldwide. Only used while timing is international. |
| `channel` | Telegram only: the channel's public name (`@fetescript`, `fetescript`, `t.me/fetescript`, `https://t.me/fetescript`, also `http://`, `telegram.me/`, the `t.me/s/` preview and a `?start=…` tail → saved as `fetescript`; 5–32 characters, a letter first, then letters, digits or `_`, not ending in `_`); used for the hand-off (FR-12). Bad name → `400 invalid_channel`; `""` clears it. |

### `GET /platforms/{platform}/best-hours?start=2026-10-26&days=7`

Each day's hours scored for this platform's audience (FR-16, FR-34). `days` 1–42 (default 7).

```json
{
  "platform": "telegram", "timezone": "Africa/Addis_Ababa", "source": "studies",
  "timing": "local", "timing_auto": true,
  "days": [ { "date": "2026-10-26", "scores": [0.21, 0.12, "… 24 values, the user's local hours"], "best": [19, 9, 20] } ]
}
```

- A score is how active the audience is at that hour of the user's day, 1.0 = the day's best. With `local` timing that is the user's own clock. With `international`, each of the platform's regions (or only the picked chips' regions) is looked up on its own clock, then weighed by its real share. The study curves per platform and weekday are reshaped by who reads the user (`audiences` in the profile).
- `timing`, `timing_auto`: as in `GET /platforms/{platform}`.
- `best`: the top three hours inside the user's posting window (`post_window_start`/`end` in `GET /profile`), best first. Hours that have passed (or start within 15 minutes) are left out, so a day in the past has `[]`. They're ranked the way approving with a day ranks them, but posts already scheduled aren't counted here: approving a second post that day can pick a later hour to keep the gap. `scores` always cover all 24 hours.
- `source` is `your_posts` once the user has 50+ posts with reactions on this platform: their own results are blended in per hour, weighted by how many posts back each hour.

---

## Phase 4 — drafting workflow (built)

### Check-ins (FR-6)

| Method and path | Body | Returns |
|---|---|---|
| `POST /checkins` | `{"text": "…", "day": "2026-10-22"}` (`day` optional: the user's own date; default today in UTC) | `201` a check-in |
| `GET /checkins` | | `{"items": [check-in]}`, newest day first (60 at most) |
| `PATCH /checkins/{id}` | `{"text"?, "day"?}` | the check-in |
| `DELETE /checkins/{id}` | | `204` |

A check-in: `{"id", "day", "text", "created_at", "updated_at"}`. Another user's id → `404`.

### `POST /drafts/generate` (changed)

`topic` may now be empty: the draft is written from the user's summary card ("Generate post" with an empty box, FR-19). With no topic **and** no card → `400 missing_topic`. `checkin_id` (optional) links the draft to the user's own check-in (`404` if it isn't theirs). Numbers in the summary card count as given facts.

### `GET /drafts`

Query (all optional): `status` (`draft|approved|published|discarded`), `platform`, `scheduled_from` / `scheduled_to` (UTC, for the calendar; sorted by time), `created_from` (UTC, e.g. the start of the user's today for Home). Returns `{"items": [row]}`, at most 100.

A row:

```json
{
  "id": "…", "platform": "x", "status": "approved",
  "text": "the current version",
  "length": { "count": 238, "limit": 280, "over": false },
  "scheduled_for": "2026-10-23T15:00:00Z", "published_at": null,
  "created_at": "…", "updated_at": "when the current version was made",
  "thread_id": "the chat it lives in"
}
```

### `GET /drafts/{id}`

A row plus the editor's data: `topic`, `checkin_id`, `versions` (`[{"id", "number", "text", "instruction", "created_at"}]`, oldest first; `instruction` is null for v1, "Edited by hand", "Restored v2" or the chat request) and `messages` (`[{"id", "role": "user|assistant", "text", "version_id", "created_at"}]`). Another user's draft → `404`.

### `PATCH /drafts/{id}`

`{"text"?, "status"?, "scheduled_for"?}`, any subset. Returns `GET /drafts/{id}`'s shape. The rules:

- `text`: a hand edit becomes a new version (no change, no version). Allowed while `status` is `draft` or `approved`; an edited approved post goes back to `draft` and keeps its `scheduled_for`, so the app can offer to approve it again for that time (only approved text goes out, rule 4; 6 Dec 2026, replacing the 28 Nov rule). The bot, the calendar and due/missed reminders only act on approved posts. `published` or `discarded` → `409 not_editable`. **Fix mistakes (6 Dec 2026):** when the profile's `fix_after_edit` is on (the default), the text first goes through one small AI call (purpose `proofread`, counted in the daily limit, prompt logged) that may fix only spelling, grammar, punctuation and spacing. The new version stores the corrected text, with `typed_text` (the words as sent) and `fix: "fixed"`; a fix that changes a hashtag, @mention, link, number or line break, or keeps less than 85% of the text, is dropped (`fix: "kept"`, the words as typed). Otherwise `fix` is `"clean"` (nothing to fix), `"limit"` (daily limit: saved as typed) or `"busy"` (AI down: saved as typed); `null` when no check ran. Versions in `DraftDetail` and cards in a thread carry `typed_text` and `fix`.
- `status: "approved"`: refused while the text is over the limit → `409 over_limit` ("Cut N characters…").
- `status: "draft"` or `"discarded"`: also takes it off the calendar (`scheduled_for` → null).
- `status: "published"` (the calendar's **Posted** button): only from `approved` → else `409 not_approved`; sets `published_at`. Final: any later status change → `409 already_published`.
- `scheduled_for`: UTC **with an offset** (a time without one → `422`). Needs `approved` (it may be approved in the same request) → else `409 not_approved`. More than 5 minutes in the past → `400 in_the_past`. `null` removes it from the calendar.

### `POST /drafts/{id}/revise`

`{"instruction": "Shorter", "selection"?: "one sentence from the text"}`. The chat (FR-10, FR-40): the AI revises the current text into a new version, using the user's voice card, summary card, topic and the platform rules, and only given facts. With `selection`, only that part changes (`400 selection_changed` if it isn't in the text any more). If a fact is missing, the assistant asks a question instead and no version is made. The same call sorts what the person wrote (6 Dec 2026): a change makes a new version; a request for another platform ("Make a LinkedIn version") makes that draft in the same thread, as `POST /drafts/{id}/convert` does, with the person's words as its chat line (the response is this draft, unchanged; read the thread again); a question about the post or Voxlace gets a short answer and no version; anything else gets "I can only help with this post. Tell me what to change, or ask me about it." Both lines are saved to `messages`; the prompt is logged. Questions and other platforms work on any post that isn't discarded; a change needs `draft` → else `409 not_editable` (the app then offers to move an approved post back to drafts). `503 ai_unavailable` when the AI is busy or gives nothing usable.

### `POST /drafts/{id}/schedule`

Approve and put on the calendar in one step (FR-45). `{"day": "2026-10-26", "at"?: "2026-10-26T13:30:00+03:00"}`.

```json
{
  "draft": { "…": "a GET /drafts row, now approved with scheduled_for" },
  "scheduled_for": "2026-10-26T16:00:00Z",
  "rank": 1,
  "warning": null
}
```

- Without `at`, the app picks the best hour of that day (the user's own day) inside their posting window and at least 15 minutes from now, skipping an hour the clock jumps over (daylight saving). The first post on that platform that day gets the best hour; later ones the best hour at least 2 h (X), 3 h (Telegram) or 4 h (LinkedIn) from the others.
- `rank`: the post's place in that day's order on this platform (1 = earliest).
- `warning`: the day is full so the gap couldn't be kept, a second LinkedIn post that day, or a picked `at` outside the posting window.
- No reason line (removed 3 Dec 2026, FR-16).
- With `at`, that time is used. It must fall on `day` in the user's time zone → else `400 wrong_day`.
- Approval rules still apply: `409 over_limit`, `409 already_published`. A discarded draft → `409 discarded` (restore it first). Another user's draft → `404 not_found`. No hour left that day → `400 no_time_left`.

### `POST /drafts/{id}/versions/{version_id}/restore`

Copies an earlier version as the newest one ("Restored v2"). Only while `draft`.

### `POST /drafts/{id}/versions/{version_id}/undo-fixes`

"Undo fixes" (6 Dec 2026): the newest version goes back to its `typed_text`; it stays the same version (`fix: "undone"`), nothing is added to the chat. Only the newest version (`409 not_newest`), only one with fixes (`409 nothing_to_undo`), only while `draft` or `approved` (`409 not_editable`).

---

## Account, limits and stats (built)

### `GET /me/usage`

Today's use against the daily limits (FR-30), per UTC day:

```json
{ "drafts": 12, "draft_limit": 40, "posts": 412, "post_limit": 3000, "resets_at": "2026-10-23T00:00:00Z", "own_key": false }
```

- `own_key` (FR-48): the user has a working AI key of their own. Drafts written on it aren't counted in `drafts`; past the limit, a user with a key keeps drafting on their key only.

- `drafts` counts every AI writing call: new drafts and chat revisions. At the limit, `POST /drafts/generate` and `POST /drafts/{id}/revise` return `429 daily_limit` (the user's text is in their own request, so nothing is lost).
- `posts` counts posts added by imports today (each is embedded once). An import that would add more new posts than are left returns `429 daily_limit` and saves nothing. Re-importing known posts costs nothing.
- Limits come from settings (`DAILY_DRAFT_LIMIT`, `DAILY_POST_LIMIT`).

### `GET /me/profile-strength`

How complete the profile is (FR-53). `percent` is the sum of the done items' weights (they add up to 100); items come in the order to suggest them, so the first not done is the next step. `tab` and `section` say where in Profile to fix it.

```json
{ "percent": 65, "items": [
  { "id": "profession", "label": "Add your profession", "weight": 10, "done": true, "tab": "about", "section": "field-discipline" },
  { "id": "posts", "label": "Import your posts so drafts sound like you", "weight": 25, "done": false, "tab": "voice", "section": "import-posts" }
] }
```

Item ids: `profession`, `posts`, `summary`, `working_on`, `getting_better`, `projects`, `audience`, `resume`, `connection`.

### `GET /me/export`

Everything the user gave Voxlace or made with it, as one JSON download (FR-38): account email and time zone, reminder, profile and summary card, resume and portfolio text, voice cards, platform settings, posts (no embeddings), check-ins, threads, and drafts with their versions and chat. `Content-Disposition: attachment`.

### `DELETE /me`

Body `{"confirm": "delete"}` (any case) → `204`. Deletes the user's row and, by cascade, every row they own: posts and embeddings, imports, profile, uploads, voice cards, check-ins, drafts, versions, chat, prompt logs, AI keys and the AI call log (FR-38, NFR-10). Anything else in `confirm` → `400 confirm_required`. The Supabase login stays; without data or an invite it can't use the app.

### Your own AI keys (FR-48, NFR-19)

#### `GET /me/ai-keys`

`providers`: `google`, `groq`, `openrouter`, `anthropic`, `openai`, `mistral` (free ones first), each as `{id, name, key_url, used_for, default_model, prefix, hint, free, steps, note}`. `prefix` is a regex every key from that provider matches (`""` = any shape; the UI detects the provider from a pasted key with it), `hint` how its keys start (`"AIza"`), `free` whether it has a free tier (shown as a "Get free key" card with its three `steps` and one honest `note`). All of it comes from `backend/app/ai/providers.py`. `keys`: the user's keys, newest first, as `{provider, last4, masked, model, status, last_error, added_at, last_used_at}`, where `masked` looks like `"sk-…a9F2"` and `model: null` means `default_model`.

- `enabled` is `false` when the server has no `AI_KEY_ENCRYPTION_KEYS`; the UI then says the feature is off.
- The key itself is never returned. `status: "rejected"` means the provider refused it on a real call; it's skipped until replaced.

#### `PUT /me/ai-keys/{provider}` → `200`

Body `{"key": "…", "model": "…" | null}`. With no model, the key is checked with a **free models-list call** (key info for OpenRouter) that spends none of its quota; with a model (or for Anthropic), with **one tiny test call** ("Reply OK") on that model. The key goes in a header, never a URL. Then it's stored encrypted, replacing any earlier key for that provider.

Refusals carry a plain fix in `message` (never the provider's raw reply) that names a free provider to try next. Nothing is stored.

- `400 invalid_key`: not shaped like a key, shaped like another provider's key ("That looks like a Groq key…"), or refused by the provider.
- `400 quota_exceeded`: the key has no free quota or credit left.
- `400 region_or_age_blocked`: the provider won't serve this account (Gemini: under 18, not age-verified, or a country without the free tier).
- `400 invalid_model`: the model name has characters no model uses.
- `503 network_error`: the provider couldn't be reached, or a per-minute limit hit. Try again.
- `503 keys_disabled`; `404 unknown_provider`.

**How keys are used:** a draft tries the user's keys first (newest first, each with its model), then Voxlace's free chain. When a user's key fails and the free chain writes the draft, the draft response's `notices` says "Your key failed, used the free model instead." Embeddings always use Voxlace's own key and model (C-7).

#### `DELETE /me/ai-keys/{provider}` → `204`

`404 not_found` when there's no key for that provider. Deleting the account removes keys too; the export lists `ai_keys` as `{provider, last4, status}` only.

### `GET /drafts/stats`

The last 7 days (FR-15): `{"created": 4, "published": 2, "publish_rate": 0.5, "edited": 0.12}`. `edited` is how much posted drafts changed from their first version on average, 0 (as written) to 1 (rewritten). Both rates are `null` when there's nothing to measure.

### Edge rules added

- `POST /checkins` and `PATCH /checkins/{id}` with only spaces → `400 missing_text`.
- `PATCH /drafts/{id}` with blank `text` → `400 missing_text`.
- An empty answer from the AI saves nothing and returns `503 ai_unavailable`.

---

## Chat board, notifications and time zone (SRS 1.3)

### Threads (FR-40, FR-46)

A thread is one conversation: what the user did today (saved as that day's check-in), the drafts made from it and every revision, in order. A message with a `card` is a draft version; every reply that changes a draft adds a new card. `POST /drafts/generate` still works and now puts its draft in a new thread of its own (its response gains `thread_id`).

| Method and path | Body | Returns |
|---|---|---|
| `POST /threads` | `{"text": "…", "day"?: "2026-10-22"}` (`day` defaults to today on the user's clock) | `201` a thread |
| `GET /threads` | | `{"items": [{"id", "title", "platforms": ["telegram"], "updated_at", "pinned", "archived"}]}`, pinned first, then last touched first, 50 at most; archived chats are included with `archived: true` |
| `PATCH /threads/{id}` | `{"title"?: "…", "pinned"?: true, "archived"?: false}` (FR-55; a field left out is unchanged; archiving also unpins) | `200` the list row; a blank title → `400 missing_title`; another user's → `404`. Doesn't change `updated_at` |
| `POST /threads/{id}/title` | | `200` the list row with a title the AI wrote from the check-in (FR-55). `429 daily_limit`, `503 ai_unavailable` (the old title stays) |
| `DELETE /threads/{id}` | | `200 {"kept_drafts": 2}`: the chat, its messages and its unapproved drafts are deleted; approved, scheduled and posted drafts stay (their `thread_id` becomes `null`). Another user's → `404` |
| `GET /threads/{id}` | | a thread; another user's → `404` |
| `POST /threads/{id}/generate` | `{"platforms": ["x", "linkedin"], "hook_type": null, "answer": null, "anyway": false}` (FR-59: when a new chat's check-in is too thin, the answer is `200` with no new drafts and `question: {kind: "shipped" \| "fixed" \| "learned" \| "general", text}`; send `answer` to add to the check-in and write, or `anyway: true` to write without asking; a chat with drafts is never asked; platforms 1–3; `hook_type` optional, FR-41: `bold_claim`, `mistake_story`, `numbered_list`, `before_after`, `question`, `story`, `how_to`, `announcement`, `observation`) | `201` a thread with one new card per platform; a platform that couldn't be written is in `failures` and the others still arrive; `notices: [{platform, message}]` says what to know about a new card, e.g. "This draft is close to one of the example posts" (FR-49) or "Check these names: Acme. You didn't tell Voxlace about them." (FR-62) |

**Live cards.** Send `Accept: text/event-stream` to `POST /threads/{id}/generate` and each card arrives as soon as it's written, instead of all of them at the end. The answer is `201` server-sent events: first a `: writing` comment, then one `data: {"platform": "linkedin", "thread": {…}}` per platform (written or failed) in the order they finish, then `data: {"done": true, "thread": {…}}`. Each `thread` is the whole thread as it stands, with `failures` and `notices` so far. Something unexpected while writing ends the stream with `data: {"error": {"code": "internal_error", "message": …}}`. A question (FR-59) and any error before writing starts (`404`, `429 busy_already`, `503`) are plain JSON as usual. Writing goes on if the reader leaves, so the cards are in the thread the next time it's opened. Without the header nothing changes: one JSON answer, cards saved in the order asked.
| `POST /drafts/{id}/convert` | `{"platform": "linkedin"}` | `201` the draft's thread with a new draft for that platform written from this one; the original is unchanged. Same platform → `400 same_platform` |
| `DELETE /drafts/{id}` | | `204`; only a `discarded` draft → else `409 not_discarded` |

A thread:

```jsonc
{
  "id": "…", "title": "Finished the Telegram importer", "checkin_id": "…",
  "checkin_text": "Finished the Telegram importer and wrote tests",
  "created_at": "…", "updated_at": "…",
  "messages": [
    { "id": "…", "role": "user", "text": "Finished the Telegram importer…", "draft_id": null, "card": null, "created_at": "…" },
    { "id": "…", "role": "assistant", "text": "", "draft_id": "d1",
      "card": { "version_id": "…", "number": 1, "text": "the draft", "length": { "count": 238, "limit": 280, "over": false } } },
    { "id": "…", "role": "user", "text": "Shorter", "draft_id": "d1", "card": null },
    { "id": "…", "role": "assistant", "text": "v2: Shorter", "draft_id": "d1", "card": { "number": 2, "…": "…" } }
  ],
  "drafts": [ /* each draft's current state, as a GET /drafts row */ ],
  "failures": [ { "platform": "linkedin", "code": "no_posts", "message": "…" } ]   // generate only
}
```

Hand edits ("Edited by hand") and restores ("Restored v2") also add a card, with `role: "user"`. Revising stays `POST /drafts/{id}/revise`; read the thread again afterwards.

### `PATCH /me`

`{"timezone": "Africa/Addis_Ababa"}` (an IANA name; unknown → `400 invalid_timezone`). Returns `GET /me`'s shape, which now includes `timezone` (default `"UTC"`). The app sends the browser's zone on first use; Profile can change it. Stored times stay UTC (NFR-16).

### `GET /me/notifications`

Asked by the app every minute (FR-35, FR-42). Nothing is ever sent from the server.

```json
{ "due": [row], "missed": [row], "checkin_reminder": true }
```

- `due`: approved posts from 10 minutes before their time to 30 minutes after.
- `missed`: approved posts whose time passed more than 30 minutes ago and that aren't marked Posted.
- `checkin_reminder`: the reminder is on, today is one of its days, its time has passed on the user's clock, and there's no check-in for today yet.

### `GET /me/reminders` · `PUT /me/reminders`

`{"enabled": true, "days": [0, 1, 2, 3, 4], "local_time": "18:00"}`: days are 0 (Monday) to 6 (Sunday); the time is on the user's own clock. Default: off, weekdays, 18:00. A day outside 0–6 → `422`.

### `GET /me/week-plan` · `PUT /me/week-plan`

The weekly plan (FR-54). `GET` returns every platform:

```json
{
  "week_start": "2026-11-30",
  "platforms": [
    { "platform": "telegram", "target": 3, "posted": 1 },
    { "platform": "x", "target": null, "posted": 0 },
    { "platform": "linkedin", "target": null, "posted": 2 }
  ]
}
```

- `week_start` is this week's Monday on the user's clock. `posted` counts drafts marked Posted (`published_at`) from that Monday 00:00 to the next Monday, on the user's clock.
- `target` is a standing number of posts a week; `null` = no plan for that platform.
- `PUT` with `{"platform": "telegram", "target": 3}` sets one platform's target and returns `GET`'s shape. `0` or `null` clears it. There is no real cap (6 Dec 2026): over 9,999 (what the column holds, with room), under 0 or an unknown platform → `422`.

### Publishing what you posted

When a draft becomes `published` and the user edited it by hand at least once, its text is also saved as one of the user's own posts (`origin: "voxlace"`, shown as "Written in Voxlace") and embedded by the background retry, so future drafts learn from it. AI text posted untouched is never learned (FR-63, ADR 0005). `GET /posts` items carry `origin`: `"import"` or `"voxlace"`.

---

## Attachments on a draft (FR-58, ADR 0003)

The files live in the user's browser, never on the server. The API knows only what it needs about them, and sees a file's bytes only in passing: when the AI reads it, and when "Post to Telegram now" sends it. It never writes them to disk or logs them.

Every draft row (`GET /drafts`, `GET /drafts/{id}`) gains `attachments`: `[{"id", "kind", "content_type", "bytes", "file_name", "sha256"}]` in posting order (empty normally). `kind` is `picture`, `video` or `pdf`. With any attachment, a Telegram draft's `length.limit` is 1,024 (Telegram's caption limit).

| Method and path | Body | Answer |
|---|---|---|
| `PUT /drafts/{id}/attachments` | `{"attachments": [{"id", "kind", "content_type", "bytes", "file_name", "sha256"}, …]}`: the whole list, in order (`[]` clears it). `id` is made by the browser (a UUID) | The draft. Checks: up to 4 pictures (JPEG, PNG, WebP; at most 10 MB each), or 1 video (MP4, MOV; at most 50 MB), or 1 PDF (at most 50 MB); no mixing kinds; no PDF on X. Breaking one → `400 bad_attachments` with the reason in `message`. Only while `draft` or `approved` → else `409 not_editable` |

- **The AI reads attachments** (`POST /threads/{id}/generate`, revisions and `POST /guest/drafts`) when the request is `multipart/form-data`: the usual JSON body as a `payload` part with an added `attachments` list (the shape above, each with `"read": true/false`; generate gives every new draft that list), and one `file` part per attachment with `read: true`, whose SHA-256 must match → else `400 attachment_mismatch`. Without files the request stays plain JSON, as now. On the free models: at most one picture of at most 2 MB → else `400 needs_own_key`. With an own key (FR-48), the file must be a kind its provider reads → else `400 provider_cant_read`. Every file is read in memory and dropped when the request ends. The prompt log records each one's kind, type, size, name and SHA-256 (rule 9).
- **Telegram:** `POST /drafts/{id}/publish` on a draft with attachments must be `multipart/form-data` with one `file` part per attachment, in order, each matching its SHA-256 → else `409 attachment_missing`. They go out with the text as the caption in one call (`sendPhoto`, `sendVideo`, `sendDocument`, or `sendMediaGroup` for 2–4 pictures). The background sender never posts a draft with attachments: at its time it is `due` (`GET /me/notifications`), like an X draft.
- **Deleted** with the draft, and with the account (`DELETE /me`). `GET /me/export` lists them as above.

## Voice input (FR-60)

### `POST /transcribe` → `200`

`multipart/form-data` with one `file` part: a recording from the browser (`audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, `audio/wav`, `audio/x-m4a`, `audio/m4a`, `audio/aac`; codec parameters are ignored), up to 2 minutes (the server refuses over 5 MB). Logged-in users only.

```json
{ "text": "Today I shipped the login page.", "note": null }
```

`text` is what was said, word for word, for the box; nothing is drafted. `note` is set when the user should check it: `"Transcribed with a backup. Check the Amharic."` The recording is never saved.

Errors: `400 bad_audio` (not a recording we read), `400 empty_audio`, `413 too_long`, `429 daily_limit` (30 a day, UTC), `503 ai_unavailable` (both models busy).

## Idea starters (FR-61, ADR 0004)

| Method and path | Body | Answer |
|---|---|---|
| `GET /ideas/starters` | | `{chips: [{key, label}], options: [{key, label}]}`: `chips` are the user's under the box (their 4 built-ins, then up to 2 of their own as `custom:0`, `custom:1`); `options` are all 8 built-ins (`quote`, `fact`, `resource`, `tip`, `myth`, `book`, `tool`, `question`) |
| `POST /ideas` | `{starter: "quote", platforms: ["x"]}` | `201` a new thread titled e.g. "Quote, with my take" (no check-in), one idea draft per platform, then an assistant message: "I wrote your take for you. Edit it so it sounds like you." plus what to check, and "I removed a link that didn't open: …" when one was removed. A platform that failed is in `failures`. `400 unknown_starter`; `429 daily_limit` |

`PUT /profile` also takes `fix_after_edit` (boolean, default `true`: Save edit fixes mistakes, 6 Dec 2026), `idea_starters` (1–4 of the built-in keys, else `422`) and `custom_starters` (0–2 strings of 1–120 characters); `GET /profile` returns both. `POST /guest/drafts` takes `starter: "quote" | "fact"` instead of a `topic` (a life quote or a general fact); one of the two is required (`422`).

## GitHub → daily dev drafts (FR-14)

Optional; off on a server without `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` (`enabled: false`).

| Method and path | Body | Answer |
|---|---|---|
| `GET /github/recent` | | FR-59: `{days: [{day, lines: [string]}]}`, the last 3 days with GitHub work worth naming in the past 7 (the user's own dates, newest first; noise and repos not OK to mention left out). Empty without GitHub |
| `GET /github` | | `{enabled, private_enabled, connected, login, private_repos, frequency, repos: [{id, full_name, private, mention_ok}], digests: [{id, day, kind, status, score, reason, angle, thread_id, based_on: [string]}]}`; the last 10 digests. Each `based_on` line carries its date in the user's time zone, e.g. `Merged a pull request in app on Fri 20 Nov: "Add the new login flow"` |
| `POST /github/connect` | | `{url}`: GitHub's authorize page (no scopes, signed `state` for this user, 10 minutes) |
| `POST /github/callback` | `{code, state}` | `GitHubOut`. `400 bad_state` when the state is expired or another user's; `400 github_refused` |
| `POST /github/install` | | `{url}`: install the GitHub App. `409 not_connected` before connecting |
| `POST /github/installation` | `{installation_id, state}` | `GitHubOut`; the app's repos are added, private ones with `mention_ok: false`. `403 not_your_installation` when it's on another GitHub account |
| `PATCH /github/repos/{id}` | `{mention_ok}` | `GitHubOut` |
| `PUT /github/settings` | `{frequency: "daily" \| "weekly" \| "highlights"}` | `GitHubOut` |
| `POST /github/digests/{id}/draft` | | "Want to post anyway?": drafts from a quiet day's items. `409 nothing_to_post`, `409 already_drafted` |
| `DELETE /github` | | `204`; token, installation link, repos, items and digests deleted. `404 not_connected` |
| `POST /webhooks/github` | GitHub's payload | No login: `X-Hub-Signature-256` must match `GITHUB_WEBHOOK_SECRET` (else `401 bad_signature`). `202` at once; `push`, `pull_request`, `release`, `installation` are stored in the background |

- **Digest `status`:** `nothing` (below the threshold or judged not worth it; `reason` says why), `suggested` (`thread_id` has the drafts), `skipped` (worth it, but no platform could be drafted).
- **Suggestions run hourly** on the API's own background job; each user is checked at `GITHUB_SUGGEST_HOUR` on their own clock, once a day. Nothing is ever posted.
- **Registering the GitHub side:**
  - an **OAuth App**: callback URL `https://<domain>/github/callback`;
  - a **GitHub App**:
    - setup URL `https://<domain>/github/callback`, with "Redirect on update" on;
    - webhook URL `https://<domain>/api/v1/webhooks/github` with a secret;
    - permissions: Contents, Pull requests and Metadata read-only;
    - events: Push, Pull request, Release.

## Telegram bot (FR-36, in V1 since 23 Nov 2026)

Optional: off until `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and `TELEGRAM_WEBHOOK_SECRET` are set. The bot posts an approved draft at its planned time (a background sender, every `TELEGRAM_SEND_SECONDS`, at most 30 minutes late; ADR 0001), or at once on "Post to Telegram now". A draft the bot couldn't send keeps the reason in `bot_error` (every draft row has it, `null` normally) and shows in `GET /me/notifications` `missed` straight away; a new time clears it. Telegram drafts for a channel the bot posts to never appear in `due`.

| Method and path | Body | Answer |
|---|---|---|
| `GET /telegram` | | `{enabled, bot_username, linked, tg_username, channel: {title, username, can_post} \| null, connect_url}`. `connect_url` is `https://t.me/<bot>?startchannel&admin=post_messages+edit_messages+delete_messages` (Telegram's channel picker with the rights ticked) |
| `POST /telegram/link` | | `{url}`: `https://t.me/<bot>?start=<token>`. The token works once, for 15 minutes, and is stored only as a SHA-256; a new one cancels the old. `404 telegram_off` when the bot isn't set up |
| `POST /telegram/channel/check` | `{channel}`: its @name, `t.me/` link or bare name | The same body as `GET /telegram`, now with the channel. Connects by asking Telegram instead of waiting for the "bot added" update, which never comes when the bot was an admin before the account was linked (3 Dec 2026). Checks: the bot is an administrator there and the linked Telegram user is its creator or an administrator. `400 bad_channel` (not a channel name), `409 not_linked`, `404 channel_not_found` (no public channel by that name), `409 bot_not_admin`, `403 not_your_channel`, `409 channel_taken` (connected to another account), `503 telegram_down`, `404 telegram_off`. Public channels only: a private channel connects through the update (remove the bot and add it again). |
| `DELETE /telegram/channel` | | `204`. Forgets the channel (the bot stays an admin there until the user removes it). `404 not_connected` |
| `POST /drafts/{id}/publish` | | `DraftDetail` with `status: "published"`: sends the text to the connected channel as plain text (with attachments: the files sent in the same request, posted with the text as the caption, FR-58), then marks it Posted (as `PATCH status: published` does, including learning from it). The draft row is locked while sending, so a second click can't post twice. Errors: `409 not_approved`, `409 already_published`, `409 over_limit`, `409 no_channel`, `409 cannot_post` (no "Post messages" right), `409 telegram_refused` (Telegram said no, e.g. the bot was removed; the draft stays approved), `409 attachment_missing` (a file wasn't sent or doesn't match: add it again on this device), `503 telegram_unavailable`, `400 not_telegram`, `404 telegram_off` |
| `POST /webhooks/telegram` | a Telegram update | No login: checked with the `X-Telegram-Bot-Api-Secret-Token` header (constant-time; `401 bad_secret` without it). Always `200 {ok: true}` otherwise, so Telegram doesn't resend. Handles `message` (`/start <token>` pairs accounts; `/start`, `/connect`, `/help`) in private chats, and `my_chat_member` in channels (`administrator` → connect to whoever added the bot, matched by their Telegram id; `left`/`kicked` → disconnect). Register it once with `setWebhook`, `allowed_updates=["message","my_chat_member"]` |

## Feedback (FR-64)

| Method and path | Body | Answer |
|---|---|---|
| `POST /feedback` → `201` | `{kind: "bug" \| "idea" \| "praise" \| "other", message, page?}` | `{id, kind, message, page, status: "new", reply: null, replied_at, reply_seen_at, created_at}`. `message` 3–4000 characters; `page` is the path it was sent from (starts with `/`). `429 too_much_feedback` after 10 in a day |
| `GET /feedback` | | `{items: [...the same shape], unseen_replies}`: your last 50, newest first, with the team's replies |
| `POST /feedback/seen` | | `204`. Marks the team's replies as read (the dot by Send feedback goes) |

Users can only read and add their own; a sent message can't be changed by them (RLS). Admins answer it under `/admin/feedback`.

## Admin (FR-57, ADR 0006)

Admins only. For anyone else every `/admin/*` route answers `404 not_found`, as if it didn't exist. The database checks the role again inside each admin function, so a missing check in the API still can't leak anything. Counts only: no route here returns anyone's posts, check-ins or prompts. Days are UTC days.

| Method and path | Body | Answer |
|---|---|---|
| `POST /me/visit` | | `204`. Any logged-in user: one more visit today in `usage_daily` (capped at 500 a day). The app calls it once per browser tab |
| `GET /admin/overview` | | `{accounts, new_7d, active_today, active_7d, active_30d, visits_30d, returning_30d, retention_cohort, retention_d7, chats, checkins, drafts, drafts_by_platform: {x, linkedin, telegram}, posted, drafts_7d, posted_7d, ai_calls_today, ai_failed_today, bot_failed_7d, admins, daily: [{day, people, visits, signups}] × 30}`. `retention_cohort`: accounts made 8–37 days ago; `retention_d7`: those of them who used Voxlace 7–13 days after joining. `drafts` and the 7-day numbers leave out guest drafts |
| `GET /admin/audit?before=&target=&limit=100` | | `{entries: [{id, admin_email, action, target_user, target_email, target_exists, details, created_at}], next_before}`, newest first; pass `next_before` as `before` for the next page (`null` at the end). Actions: `admin.grant` (`details.role`), `admin.revoke`, `user.suspend` (`details.until`), `user.unsuspend`, `user.delete`, `feedback.reply`, `feedback.status`. A line made on the server says `admin_email: "server command"` |
| `GET /admin/users?q=&limit=50&offset=0` | | `{users: [{id, email, created_at, last_active, drafts, posted, role, suspended_until}], total}`, newest first; `q` searches the email (`%` and `_` are plain letters). `last_active` is a UTC day or `null` |
| `GET /admin/users/{id}` | | `{id, email, created_at, timezone, last_active, active_days_30d, role, suspended_until, chats, checkins, posts, drafts, posted, drafts_7d, posted_7d, ai_calls_30d, telegram, github}`: counts only. `404` when the account is gone |
| `PUT /admin/users/{id}/role` | `{role: "admin" \| "super" \| null}` | The person, as above. **Super admins only** (`403 super_only`). `409 own_account`: nobody changes their own role. Audit `admin.grant` (`details.role`, `details.was`) or `admin.revoke` |
| `POST /admin/users/{id}/suspend` | `{duration: "1d" \| "7d" \| "30d" \| "forever"}` | The person. Super admins only. `"forever"` stores 9999-12-31 ("until lifted"). `409 is_admin`: remove their admin access first; `409 own_account`. While suspended every other route answers them `403 account_suspended`, `GET /me` says `suspended_until`, and the bot doesn't post their Telegram drafts. Audit `user.suspend` (`details.until`) |
| `DELETE /admin/users/{id}/suspend` | | The person, `suspended_until: null`. Super admins only. Audit `user.unsuspend` |
| `DELETE /admin/users/{id}` | | `204`. Super admins only. Deletes the account and everything in it, like `DELETE /me`; the login at Supabase stays, so they could sign up again (suspend to keep someone out). `409 is_admin`, `409 own_account`. Audit `user.delete`, kept after the account is gone |
| `GET /admin/feedback/counts` | | `{new, open}` (`open` = new or in progress): the inbox badge and the Overview banner |
| `GET /admin/feedback?status=&limit=100&offset=0` | | `{items: [{id, user_id, email, kind, message, page, status, reply, replied_at, created_at}], total}`, newest first; `status` is `new`, `in_progress`, `resolved` or `archived` (none: all) |
| `PATCH /admin/feedback/{id}` | `{status, reply?}` | The item. Any admin. `reply` left out keeps it, `""` removes it; a new reply is shown to the sender as unseen. Audit `feedback.reply` or `feedback.status` (`details.feedback`, `details.status`). `404` when it's gone |
| `GET /admin/system` | | `{groups: [{title, checks: [{label, ok, value, hint}]}]}`. `ok`: `true` fine, `false` needs attention, `null` just how it's set up. A secret's `value` is only `"Set"` or `"Not set"`; `hint` names the setting |
| `GET /admin/ai?days=14` | | The AI over the last `days` UTC days (1–90, default 14), from `ai_calls`: `{days, calls, failed, people, guest_calls, own_key_calls, daily: [{day, calls, failed}], models: [{provider, model, calls, failed, median_ms, p95_ms, tokens_in, tokens_out}], purposes: [{purpose, calls, failed}], errors: [{error, calls}]}`. Times are for answered calls; `errors` is the top 8, cut to 120 characters. Numbers and the providers' error messages only, never prompts or drafts |

The first super admin is made on the server: `python -m app.dev make-admin you@example.com --super` (the account must have signed in once). `--remove` takes admin access away.

## Later phases (shape to be agreed at the start of each phase)

| Phase | Method and path | Purpose |
|---|---|---|
| After V1 | Replies to the bot as check-ins | FR-43 |
