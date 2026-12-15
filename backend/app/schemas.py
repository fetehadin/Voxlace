"""Request and response bodies. They mirror docs/API.md; change both together."""

import uuid
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

Platform = Literal["telegram", "x", "linkedin"]
# FR-41: how a post opens, as the inspiration pool is tagged.
HookType = Literal[
    "bold_claim", "mistake_story", "numbered_list", "before_after", "question", "story",
    "how_to", "announcement", "observation",
]  # fmt: skip


class HealthOut(BaseModel):
    api: str
    db: str


class ImportOut(BaseModel):
    id: uuid.UUID
    platform: Platform
    status: Literal["parsing", "embedding", "done", "failed"]
    parsed: int
    skipped: dict[str, int]
    embedded: int
    waiting: int = Field(description="Posts from this import still waiting to be embedded")
    premium_hint: bool | None = Field(
        default=None,
        description="X only, on upload: a recent post over 280 suggests Premium (Q31)",
    )


class PostOut(BaseModel):
    id: uuid.UUID
    platform: Platform
    text: str
    posted_at: datetime
    likes: int
    pinned: bool
    excluded: bool
    embedded: bool
    origin: Literal["import", "voxlace"] = Field(
        "import", description='"voxlace": a post you edited and posted through Voxlace'
    )


class PostPatchIn(BaseModel):
    """FR-25: pin a post (always an example) or exclude it (never one). Setting one clears
    the other: a post can't be both."""

    pinned: bool | None = None
    excluded: bool | None = None


class PostsPage(BaseModel):
    items: list[PostOut]
    next_cursor: str | None


class GenerateIn(BaseModel):
    platform: Platform
    topic: str = Field(
        "", max_length=4000, description="Empty = write from the summary card (needs one)"
    )
    checkin_id: uuid.UUID | None = None
    hook_type: HookType | None = Field(None, description="FR-41: shape examples that open this way")


class LengthOut(BaseModel):
    count: int
    limit: int
    over: bool


class Attachment(BaseModel):
    """A file on a draft (FR-58, ADR 0003): what it is, never its bytes, which stay in the
    user's browser. `id` is made by the browser."""

    id: uuid.UUID
    kind: Literal["picture", "video", "pdf"]
    content_type: str = Field(max_length=64)
    bytes: int = Field(ge=1)
    file_name: str = Field(max_length=255)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class AttachmentsIn(BaseModel):
    attachments: list[Attachment] = Field(max_length=10, description="The whole list, in order")


class DraftOut(BaseModel):
    id: uuid.UUID
    platform: Platform
    status: str
    text: str
    length: LengthOut
    model: str | None
    examples_used: int
    created_at: datetime
    thread_id: uuid.UUID
    notices: list[str] = Field(default_factory=list, description="FR-49: e.g. close to an example")


class PromptOut(BaseModel):
    prompt: str
    model: str
    model_version: str | None
    provider: str


class MeOut(BaseModel):
    id: uuid.UUID
    email: str
    admitted: bool  # invite redeemed or email allowed (FR-28)
    privacy_accepted: bool  # uploads are blocked until true (FR-37)
    timezone: str = Field("UTC", description='IANA name, e.g. "Africa/Addis_Ababa" (NFR-16)')
    admin_role: Literal["admin", "super"] | None = None  # FR-57: shows the Admin page
    suspended_until: datetime | None = None  # FR-57: set while suspended; year 9999 = until lifted


class StrengthItemOut(BaseModel):
    id: str
    label: str
    weight: int
    done: bool
    tab: str
    section: str


class ProfileStrengthOut(BaseModel):
    """GET /me/profile-strength (FR-53): 0–100, and what to do next."""

    percent: int
    items: list[StrengthItemOut]


class MePatchIn(BaseModel):
    timezone: str = Field(min_length=1, max_length=64)


class WeekPlanPlatformOut(BaseModel):
    platform: Platform
    target: int | None = Field(description="Posts a week the user means to make; null = no plan")
    posted: int = Field(description="Drafts marked Posted this week, on the user's clock")


class WeekPlanOut(BaseModel):
    """GET/PUT /me/week-plan (FR-54)."""

    week_start: date = Field(description="This week's Monday, on the user's clock")
    platforms: list[WeekPlanPlatformOut]


class WeekPlanIn(BaseModel):
    platform: Platform
    target: int | None = Field(ge=0, le=9999, description="null or 0 clears the plan; no real cap")


class ReminderIO(BaseModel):
    """GET/PUT /me/reminders (FR-42): the daily check-in reminder, shown in the app."""

    enabled: bool
    days: list[int] = Field(description="0 = Monday … 6 = Sunday")
    local_time: time = Field(description='In the user\'s own time zone, e.g. "18:00"')

    @field_validator("days")
    @classmethod
    def _weekdays(cls, days: list[int]) -> list[int]:
        if any(d not in range(7) for d in days):
            raise ValueError("days are 0 (Monday) to 6 (Sunday)")
        return days


class UsageOut(BaseModel):
    """GET /me/usage (FR-30): per UTC day."""

    drafts: int
    draft_limit: int
    posts: int
    post_limit: int
    resets_at: datetime
    own_key: bool = Field(
        False, description="FR-48: the user has a working AI key; its drafts aren't counted"
    )


class DeleteMeIn(BaseModel):
    confirm: str = Field(max_length=20, description='Must be "delete"')


class InviteIn(BaseModel):
    code: str = Field(min_length=1, max_length=64)


class Project(BaseModel):
    """One of the user's projects (FR-17, FR-40). Only the name is required."""

    name: str = Field(min_length=1, max_length=120)
    line: str = Field("", max_length=300)
    link: str = Field("", max_length=500)
    status: Literal["", "idea", "building", "live", "paused", "done"] = ""

    @field_validator("name", "line", "link", mode="before")
    @classmethod
    def _strip(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v


AudienceKind = Literal["", "peers", "clients", "employers", "public"]
MainGoal = Literal["", "teach", "sell", "hire", "network", "announce"]


IdeaKey = Literal["quote", "fact", "resource", "tip", "myth", "book", "tool", "question"]


class StarterOut(BaseModel):
    key: str = Field(description='A built-in ("quote") or one of their own ("custom:0")')
    label: str


class StartersOut(BaseModel):
    """FR-61: the chips under the box, and every built-in to pick from in Profile."""

    chips: list[StarterOut]
    options: list[StarterOut]


class IdeaIn(BaseModel):
    starter: str = Field(min_length=1, max_length=20)
    platforms: list[Platform] = Field(min_length=1, max_length=3)


class ProfileOut(BaseModel):
    """GET /profile: everything the user told Voxlace (FR-17, FR-18, FR-24, FR-33, FR-44)."""

    role: str
    stack: str
    current_projects: str
    focus: str
    goal: str
    topics: str
    audience: str
    avoid_list: str
    voice_words: str
    links: str
    discipline: str = Field(description="Their profession, e.g. developer, nurse, designer")
    audience_kind: AudienceKind
    main_goal: MainGoal
    audiences: list[str] = Field(
        description="Who reads them (FR-16): chips such as developers, or their own words"
    )
    usual_hours: str
    language: str = Field(description='"auto" = the same language mix as their posts')
    excluded_hashtags: list[str]
    summary_card: str
    summary_updated_at: datetime | None
    post_window_start: time = Field(description="The hours they can post, on their clock")
    post_window_end: time
    seniority: str
    facts: str
    emoji_habit: str
    hashtag_habit: str
    portfolio_url: str
    projects: list[Project]
    idea_starters: list[IdeaKey] = Field(description="FR-61: the 4 built-ins under the box")
    custom_starters: list[str] = Field(description="FR-61: up to 2 of their own")
    fix_after_edit: bool = Field(True, description="Fix mistakes after a hand edit")


class SummaryOut(ProfileOut):
    """POST /profile/summary: the profile with the new card, and any name in it that the
    answers never gave, for the user to check (FR-18)."""

    unknown_names: list[str] = Field(default_factory=list)


class ProfileIn(BaseModel):
    """PUT /profile: send only the fields that change."""

    role: str | None = Field(None, max_length=500)
    stack: str | None = Field(None, max_length=1000)
    current_projects: str | None = Field(None, max_length=2000)
    focus: str | None = Field(None, max_length=1000)
    goal: str | None = Field(None, max_length=1000)
    topics: str | None = Field(None, max_length=2000)
    audience: str | None = Field(None, max_length=2000)
    avoid_list: str | None = Field(None, max_length=2000)
    voice_words: str | None = Field(None, max_length=500)
    links: str | None = Field(None, max_length=2000)
    discipline: str | None = Field(None, max_length=500)
    audience_kind: AudienceKind | None = None
    main_goal: MainGoal | None = None
    audiences: list[Annotated[str, Field(min_length=1, max_length=40)]] | None = Field(
        None, max_length=10
    )
    usual_hours: str | None = Field(None, max_length=500)
    language: str | None = Field(None, min_length=2, max_length=32)
    excluded_hashtags: list[str] | None = Field(None, max_length=200)
    summary_card: str | None = Field(None, max_length=3000)
    post_window_start: time | None = None
    post_window_end: time | None = None
    seniority: str | None = Field(None, max_length=200)
    facts: str | None = Field(None, max_length=3000)
    emoji_habit: str | None = Field(None, max_length=300)
    hashtag_habit: str | None = Field(None, max_length=300)
    portfolio_url: str | None = Field(None, max_length=500)
    projects: list[Project] | None = Field(None, max_length=20)
    idea_starters: list[IdeaKey] | None = Field(
        None, min_length=1, max_length=4, description="FR-61: the built-ins under the box"
    )
    custom_starters: list[Annotated[str, Field(min_length=1, max_length=120)]] | None = Field(
        None, max_length=2, description="FR-61: up to 2 of their own"
    )
    fix_after_edit: bool | None = None


class UploadOut(BaseModel):
    """A resume or portfolio page as cleaned text (FR-20, FR-21)."""

    id: uuid.UUID
    kind: Literal["resume", "portfolio"]
    source: str
    text: str
    removed: dict[str, int]
    reviewed: bool
    created_at: datetime
    updated_at: datetime


class UploadsOut(BaseModel):
    items: list[UploadOut]


class PortfolioIn(BaseModel):
    url: str = Field(min_length=4, max_length=500)


class UploadPatchIn(BaseModel):
    text: str | None = Field(None, max_length=20_000)
    reviewed: bool | None = None


class RulesOut(BaseModel):
    char_limit: int
    counting_rule: str
    tone_notes: str
    structure_notes: str


class VoiceStatsOut(BaseModel):
    post_count: int
    thin: bool = Field(description="Fewer than 20 posts: the voice may be off (FR-5)")
    median_length: int
    median_lines: int
    emoji_share: float
    hashtag_share: float
    link_share: float
    question_share: float
    ethiopic_share: float
    top_hashtags: list[str]


Timing = Literal["international", "local"]
RegionGroup = Literal[
    "americas", "europe_west_africa", "east_africa_middle_east", "south_asia", "east_asia_oceania"
]


class PlatformOut(BaseModel):
    """GET /platforms/{platform}: the Profile tab for one platform (FR-22)."""

    platform: Platform
    rules: RulesOut
    effective_limit: int = Field(description="The limit drafts are checked against (Q31)")
    stats: VoiceStatsOut
    voice_card: str
    voice_card_updated_at: datetime | None
    x_premium: bool | None = Field(description="X only; null = not known yet")
    premium_source: Literal["user", "export"] | None
    timing: Timing = Field(description="FR-16: where the hours are timed for")
    timing_auto: bool = Field(description="True while the app decides; false once the user chose")
    regions: list[RegionGroup] = Field(description="International only; [] = worldwide")
    channel: str | None = Field(description="Telegram only")


class VoiceCardIn(BaseModel):
    voice_card: str = Field(max_length=3000)


class PlatformSettingsIn(BaseModel):
    """PUT /platforms/{platform}/settings: send only what changes."""

    x_premium: bool | None = Field(None, description="X only")
    timing_mode: Literal["auto", "international", "local"] | None = Field(
        None, description='"auto" hands the choice back to the app'
    )
    regions: list[RegionGroup] | None = Field(None, max_length=5)
    channel: str | None = Field(
        None, max_length=64, description="Telegram only: the channel's public name, e.g. fetescript"
    )


class BestHoursDayOut(BaseModel):
    date: date
    scores: list[float] = Field(description="Your local hours 0–23; the day's best is 1.0")
    best: list[int] = Field(description="Top hours inside your posting window, best first")


class BestHoursOut(BaseModel):
    """GET /platforms/{platform}/best-hours (FR-16, FR-34)."""

    platform: Platform
    timezone: str
    source: Literal["studies", "your_posts"]
    timing: Timing
    timing_auto: bool
    days: list[BestHoursDayOut]


class ScheduleIn(BaseModel):
    day: date = Field(description="The user's own calendar day")
    at: AwareDatetime | None = Field(None, description="A time the user picked; else the app picks")


DraftStatus = Literal["draft", "approved", "published", "discarded"]


class CheckinIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    day: date | None = Field(None, description="The user's own calendar day; default today (UTC)")


class CheckinPatchIn(BaseModel):
    text: str | None = Field(None, min_length=1, max_length=4000)
    day: date | None = None


class CheckinOut(BaseModel):
    id: uuid.UUID
    day: date
    text: str
    created_at: datetime
    updated_at: datetime


class CheckinsOut(BaseModel):
    items: list[CheckinOut]


class DraftRowOut(BaseModel):
    """One row of the library, Home's list or the calendar (FR-11, FR-13)."""

    id: uuid.UUID
    platform: Platform
    status: DraftStatus
    text: str
    length: LengthOut
    scheduled_for: datetime | None
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime = Field(description="When the current version was made")
    thread_id: uuid.UUID | None = None
    bot_error: str | None = Field(
        default=None,
        description="Why the Telegram bot couldn't post it at its time (it's then missed)",
    )
    attachments: list[Attachment] = Field(default_factory=list, description="In posting order")


class DraftsOut(BaseModel):
    items: list[DraftRowOut]


class ScheduleOut(BaseModel):
    """POST /drafts/{id}/schedule (FR-45): approved and on the calendar."""

    draft: DraftRowOut
    scheduled_for: datetime
    rank: int = Field(description="1 = the first post on this platform that day")
    warning: str | None


class NotificationsOut(BaseModel):
    """GET /me/notifications (FR-35, FR-42): asked every minute by the app."""

    due: list[DraftRowOut] = Field(description="Approved, from 10 min before to 30 min after")
    missed: list[DraftRowOut] = Field(description="Approved, time passed 30+ min ago, not posted")
    checkin_reminder: bool


class ThreadIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    day: date | None = Field(None, description="The user's own day; default today, their time")


class ThreadGenerateIn(BaseModel):
    platforms: list[Platform] = Field(min_length=1, max_length=3)
    hook_type: HookType | None = Field(
        None, description="FR-41: only shape examples that open this way; empty = any"
    )
    answer: str | None = Field(
        None, max_length=4000, description="FR-59: the answer to the question; joins the check-in"
    )
    anyway: bool = Field(False, description="FR-59: write from the profile without asking")


class QuestionOut(BaseModel):
    """FR-59: asked instead of writing drafts when the check-in is too thin."""

    kind: Literal["shipped", "fixed", "learned", "general"]
    text: str


class GitHubDayOut(BaseModel):
    day: date
    lines: list[str]


class GitHubRecentOut(BaseModel):
    days: list[GitHubDayOut] = Field(description="Newest first, at most 3, the last 7 days")


class ConvertIn(BaseModel):
    platform: Platform


class ThreadRowOut(BaseModel):
    id: uuid.UUID
    title: str
    platforms: list[Platform]
    updated_at: datetime
    pinned: bool = Field(description="FR-55: kept at the top of the history")
    archived: bool = Field(description="FR-55: folded under Archived")


class ThreadPatchIn(BaseModel):
    """FR-55: rename, pin or archive a chat. A field left out stays as it is."""

    title: str | None = Field(None, min_length=1, max_length=120)
    pinned: bool | None = None
    archived: bool | None = None


class ThreadDeletedOut(BaseModel):
    kept_drafts: int = Field(description="Approved, scheduled or posted drafts that stay")


class ThreadsOut(BaseModel):
    items: list[ThreadRowOut]


class CardOut(BaseModel):
    """A draft version shown as a card in the thread."""

    version_id: uuid.UUID
    number: int
    text: str
    length: LengthOut
    typed_text: str | None = Field(
        None, description="The words as typed, when Save edit corrected mistakes in them"
    )
    fix: Literal["fixed", "clean", "kept", "limit", "busy", "undone"] | None = Field(
        None, description="What the mistake check after a hand edit did; null: none ran"
    )


class ThreadMessageOut(BaseModel):
    id: uuid.UUID
    role: Literal["user", "assistant"]
    text: str
    draft_id: uuid.UUID | None
    card: CardOut | None = Field(description="Set when this message is a draft version")
    created_at: datetime


class GenerateFailureOut(BaseModel):
    platform: Platform
    code: str
    message: str


class GenerateNoticeOut(BaseModel):
    platform: Platform
    message: str


class ThreadOut(BaseModel):
    id: uuid.UUID
    title: str
    checkin_id: uuid.UUID | None
    checkin_text: str
    created_at: datetime
    updated_at: datetime
    messages: list[ThreadMessageOut]
    drafts: list[DraftRowOut] = Field(description="Each draft's current state, oldest first")
    failures: list[GenerateFailureOut] = Field(
        default_factory=list, description="Platforms that couldn't be written (generate only)"
    )
    notices: list[GenerateNoticeOut] = Field(
        default_factory=list, description="Things to know about a new card (generate only)"
    )
    question: QuestionOut | None = Field(
        None, description="FR-59: asked instead of drafts; nothing was written (generate only)"
    )


class VersionOut(BaseModel):
    id: uuid.UUID
    number: int
    text: str
    instruction: str | None
    created_at: datetime
    typed_text: str | None = None
    fix: str | None = None


class MessageOut(BaseModel):
    id: uuid.UUID
    role: Literal["user", "assistant"]
    text: str
    version_id: uuid.UUID | None
    created_at: datetime


class DraftDetailOut(DraftRowOut):
    """GET /drafts/{id}: the editor's data (FR-10, FR-40)."""

    topic: str
    checkin_id: uuid.UUID | None
    versions: list[VersionOut]
    messages: list[MessageOut]


class DraftPatchIn(BaseModel):
    text: str | None = Field(None, min_length=1, max_length=30_000)
    status: DraftStatus | None = None
    scheduled_for: AwareDatetime | None = Field(
        None, description="UTC; null takes it off the calendar. Needs approval."
    )


class ReviseIn(BaseModel):
    instruction: str = Field(min_length=1, max_length=2000)
    selection: str | None = Field(None, max_length=5000, description="Change only this part")


class DraftStatsOut(BaseModel):
    """GET /drafts/stats (FR-15): the last 7 days."""

    created: int
    published: int
    publish_rate: float | None = Field(description="published / created, 0–1; null with none")
    edited: float | None = Field(
        description="Average edit of posted drafts from v1, 0 (as written) – 1 (rewritten)"
    )


# ---- guest mode (FR-47)


class GuestDraftIn(BaseModel):
    topic: str = Field("", max_length=4000)
    platforms: list[Platform] = Field(min_length=1, max_length=3)
    starter: Literal["quote", "fact"] | None = Field(
        None, description="FR-61: a life quote or a general fact instead of a topic"
    )

    @model_validator(mode="after")
    def _topic_or_starter(self) -> "GuestDraftIn":
        if not self.topic.strip() and self.starter is None:
            raise ValueError("write what you did today, or pick a starter")
        return self


class GuestDraftOut(BaseModel):
    platform: Platform
    text: str
    length: LengthOut
    receipt: str = Field(
        description="Signed draft + prompt + model. Keep it in the browser; send it to "
        "POST /threads/claim after login to save the draft"
    )


class GuestDraftsOut(BaseModel):
    drafts: list[GuestDraftOut]
    failures: list[GenerateFailureOut] = Field(default_factory=list)


class GuestReviseIn(BaseModel):
    receipt: str = Field(min_length=1, max_length=200_000)
    instruction: str = Field(min_length=1, max_length=2000)


class GuestReviseOut(BaseModel):
    draft: GuestDraftOut | None = Field(description="The new version; null with a question")
    question: str | None = Field(description="Set when it needs a fact you didn't give")


class ClaimIn(BaseModel):
    receipts: list[str] = Field(min_length=1, max_length=6)
    # Each receipt holds a prompt (a few KB; Amharic is 3 bytes a character, base64 adds a
    # third). The route checks each one's size; the list length is checked here.


AIProvider = Literal["google", "groq", "openai", "anthropic", "openrouter", "mistral"]


class AIKeyIn(BaseModel):
    """PUT /me/ai-keys/{provider} (FR-48). The key is checked, encrypted and never returned."""

    key: str = Field(min_length=1, max_length=300)
    model: str | None = Field(
        None, max_length=128, description="Empty = the provider's default (`default_model`)"
    )


class AIKeyOut(BaseModel):
    provider: AIProvider
    last4: str
    masked: str = Field(description='The key as shown, e.g. "sk-…a9F2"; never the key')
    model: str | None = Field(description="The model it writes with; null = the default")
    status: Literal["active", "rejected"]
    last_error: str | None
    added_at: datetime
    last_used_at: datetime | None


class AIProviderOut(BaseModel):
    id: AIProvider
    name: str
    key_url: str
    used_for: str
    default_model: str
    prefix: str = Field("", description="A regex every key from this provider matches; '' = any")
    hint: str = Field("", description="How its keys start, e.g. 'AIza'")
    free: bool = Field(False, description="Has a free tier: shown as a 'Get free key' card")
    steps: list[str] = []
    note: str = ""


class AIKeysOut(BaseModel):
    """GET /me/ai-keys: whether the feature is on, the providers, and the user's keys."""

    enabled: bool
    providers: list[AIProviderOut]
    keys: list[AIKeyOut]


GitHubFrequency = Literal["daily", "weekly", "highlights"]


class GitHubRepoOut(BaseModel):
    id: uuid.UUID
    full_name: str
    private: bool
    mention_ok: bool = Field(description="May drafts name this repo and its details?")


class GitHubDigestOut(BaseModel):
    id: uuid.UUID
    day: date
    kind: Literal["daily", "weekly"]
    status: Literal["nothing", "suggested", "skipped"]
    score: int
    reason: str
    angle: str | None
    thread_id: uuid.UUID | None = Field(description="The suggested drafts, when there are some")
    based_on: list[str] = Field(description="The commits, PRs and releases it used")


class GitHubOut(BaseModel):
    """GET /github (FR-14)."""

    enabled: bool = Field(description="Connecting GitHub is switched on for this app")
    private_enabled: bool = Field(description="The GitHub App for private repos is set up")
    connected: bool
    login: str | None
    private_repos: bool = Field(description="The GitHub App is installed for this user")
    frequency: GitHubFrequency
    repos: list[GitHubRepoOut]
    digests: list[GitHubDigestOut]


class GitHubLinkOut(BaseModel):
    url: str


class GitHubCallbackIn(BaseModel):
    code: str = Field(min_length=1, max_length=200)
    state: str = Field(min_length=1, max_length=2000)


class GitHubInstallationIn(BaseModel):
    installation_id: int = Field(gt=0)
    state: str = Field(min_length=1, max_length=2000)


class GitHubSettingsIn(BaseModel):
    frequency: GitHubFrequency


class GitHubRepoIn(BaseModel):
    mention_ok: bool


class TelegramChannelOut(BaseModel):
    title: str
    username: str | None
    can_post: bool


class TelegramOut(BaseModel):
    """GET /telegram (FR-36). `enabled`: the bot is set up on this server."""

    enabled: bool
    bot_username: str | None
    linked: bool
    tg_username: str | None
    channel: TelegramChannelOut | None
    connect_url: str | None


class TelegramChannelCheckIn(BaseModel):
    """POST /telegram/channel/check: the channel's @name, its t.me link, or the bare name."""

    channel: str = Field(min_length=1, max_length=200)


class TelegramLinkOut(BaseModel):
    url: str


class TranscriptOut(BaseModel):
    """FR-60: what was said, word for word, for the user to edit."""

    text: str
    note: str | None = Field(
        None, description='e.g. "Transcribed with a backup. Check the Amharic."'
    )


# --- Admin (FR-57): numbers only, never post text ---


class AdminDayOut(BaseModel):
    day: date  # a UTC day
    people: int
    visits: int
    signups: int


class AdminOverviewOut(BaseModel):
    accounts: int
    new_7d: int
    active_today: int
    active_7d: int
    active_30d: int
    visits_30d: int
    returning_30d: int
    retention_cohort: int  # joined 8–37 days ago
    retention_d7: int  # …and came back 7–13 days after joining
    chats: int
    checkins: int
    drafts: int
    drafts_by_platform: dict[str, int]
    posted: int
    drafts_7d: int
    posted_7d: int
    ai_calls_today: int
    ai_failed_today: int
    bot_failed_7d: int
    admins: int
    daily: list[AdminDayOut]


class AuditEntryOut(BaseModel):
    id: int
    admin_email: str
    action: str
    target_user: uuid.UUID | None
    target_email: str | None
    target_exists: bool
    details: dict
    created_at: datetime


class AuditLogOut(BaseModel):
    entries: list[AuditEntryOut]
    next_before: int | None  # pass as ?before= for the next page


class SystemCheckOut(BaseModel):
    label: str
    ok: bool | None  # None: neither good nor bad, just how it's set up
    value: str
    hint: str | None = None


class SystemGroupOut(BaseModel):
    title: str
    checks: list[SystemCheckOut]


class SystemOut(BaseModel):
    groups: list[SystemGroupOut]


class AdminUserRowOut(BaseModel):
    id: uuid.UUID
    email: str
    created_at: datetime
    last_active: date | None  # a UTC day
    drafts: int
    posted: int
    role: Literal["admin", "super"] | None
    suspended_until: datetime | None


class AdminUsersOut(BaseModel):
    users: list[AdminUserRowOut]
    total: int


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: str
    created_at: datetime
    timezone: str
    last_active: date | None
    active_days_30d: int
    role: Literal["admin", "super"] | None
    suspended_until: datetime | None
    chats: int
    checkins: int
    posts: int  # their own posts (imported or learned)
    drafts: int
    posted: int
    drafts_7d: int
    posted_7d: int
    ai_calls_30d: int
    telegram: bool
    github: bool


class AdminRoleIn(BaseModel):
    role: Literal["admin", "super"] | None  # null takes admin access away


class AdminSuspendIn(BaseModel):
    duration: Literal["1d", "7d", "30d", "forever"]


# --- Feedback (FR-64) ---

FeedbackKind = Literal["bug", "idea", "praise", "other"]
FeedbackStatus = Literal["new", "in_progress", "resolved", "archived"]


class FeedbackIn(BaseModel):
    kind: FeedbackKind
    message: str = Field(min_length=3, max_length=4000)
    page: str | None = Field(None, max_length=200, pattern=r"^/")

    @field_validator("message")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if len(v.strip()) < 3:
            raise ValueError("Write at least a few words.")
        return v


class FeedbackOut(BaseModel):
    id: uuid.UUID
    kind: FeedbackKind
    message: str
    page: str | None
    status: FeedbackStatus
    reply: str | None
    replied_at: datetime | None
    reply_seen_at: datetime | None
    created_at: datetime


class FeedbackListOut(BaseModel):
    items: list[FeedbackOut]
    unseen_replies: int


class AdminFeedbackOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    email: str
    kind: FeedbackKind
    message: str
    page: str | None
    status: FeedbackStatus
    reply: str | None
    replied_at: datetime | None
    created_at: datetime


class AdminFeedbackListOut(BaseModel):
    items: list[AdminFeedbackOut]
    total: int


class FeedbackCountsOut(BaseModel):
    new: int
    open: int  # new or in progress


class AdminFeedbackPatchIn(BaseModel):
    status: FeedbackStatus
    reply: str | None = Field(None, max_length=4000)  # null leaves it; "" removes it


class AdminAIDayOut(BaseModel):
    day: date
    calls: int
    failed: int


class AdminAIModelOut(BaseModel):
    provider: str
    model: str
    calls: int
    failed: int
    median_ms: int | None
    p95_ms: int | None
    tokens_in: int
    tokens_out: int


class AdminAIPurposeOut(BaseModel):
    purpose: str
    calls: int
    failed: int


class AdminAIErrorOut(BaseModel):
    error: str
    calls: int


class AdminAIOut(BaseModel):
    days: int
    calls: int
    failed: int
    people: int
    guest_calls: int
    own_key_calls: int
    daily: list[AdminAIDayOut]
    models: list[AdminAIModelOut]
    purposes: list[AdminAIPurposeOut]
    errors: list[AdminAIErrorOut]


class AdminErrorDayOut(BaseModel):
    day: date
    errors: int


class AdminErrorKindOut(BaseModel):
    error_type: str
    location: str
    count: int
    last_at: datetime


class AdminErrorOut(BaseModel):
    request_id: str
    method: str
    route: str
    status: int
    error_type: str
    location: str
    created_at: datetime


class AdminErrorsOut(BaseModel):
    """Unexpected server errors (migration 0032): where they happened, never their message."""

    days: int
    total: int
    daily: list[AdminErrorDayOut]
    kinds: list[AdminErrorKindOut]
    recent: list[AdminErrorOut]
