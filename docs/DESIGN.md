# Design Guide — Voxlace

How Voxlace should look, feel and behave, and how to design it with Claude Code. Read this before building any screen. Requirements still live in [`SRS.md`](SRS.md); this guide says how to present them.

> **The one idea behind every screen:** the user is the author, Voxlace is the drafter. Every screen should make it obvious what the AI wrote, why, and what will happen when the user clicks.

---

## Contents

1. [Design principles](#1-design-principles)
2. [Information architecture](#2-information-architecture)
3. [Core flows](#3-core-flows)
4. [Screen specs](#4-screen-specs)
5. [Visual direction](#5-visual-direction)
6. [Components](#6-components)
7. [States: loading, empty, error](#7-states-loading-empty-error)
8. [Writing in the interface](#8-writing-in-the-interface)
9. [Accessibility](#9-accessibility)
10. [Responsive and motion](#10-responsive-and-motion)
11. [Designing with Claude Code](#11-designing-with-claude-code)
12. [Design QA checklist](#12-design-qa-checklist)
13. [Sources](#13-sources)

---

## 1. Design principles

Grounded in Microsoft's 18 Guidelines for Human-AI Interaction (G1–G18) and research on editing text with LLMs.

| # | Principle | What it means on screen | Grounded in |
|---|---|---|---|
| 1 | **You're the author** | Nothing leaves the app without an explicit Approve, Approve and send, or Send now click. Buttons say what happens ("Write 3 drafts", "Approve and send"), not "Submit"; Send now's tooltip says how it goes out ("Copy and open LinkedIn"), §8. | G16 (convey consequences), FR-12, NFR-6 |
| 2 | **Just the draft** | The editor shows the draft and nothing about how it was made: no sources, no model names, no scores. The user judges the words and gives feedback. Pinning and excluding past posts (FR-25) lives in Voice. *(Changed 19 Oct 2026 at the product owner's request; replaces "Show your sources".)* The exact prompt (NFR-15) shows only in development builds (owner, 2 Nov 2026). | Calm by default; FR-11 still labels it "AI draft" |
| 3 | **Be honest about quality** | Show voice strength per platform from post count ("12 posts: voice is still learning"). Never promise a perfect match. | G1–G2 (what it can do, how well), FR-5 |
| 4 | **Fix in one click** | Quick revisions (Shorter, Punchier, More casual) sit next to a free-text "Tell it what to change" box. People use both. | G9 (efficient correction); toolbar + free-prompt study |
| 5 | **Preview the real thing** | Drafts render the way each platform shows them: X's limit and line breaks, LinkedIn's "see more" fold at about 210 characters. | Platform rules, FR-9 |
| 6 | **Never lose input** | A failed or slow generation keeps the topic, check-in and edits exactly where they were. | NFR-4 |
| 7 | **Remember, then adapt slowly** | Recent topics and check-ins stay one click away. Voice cards change only when the user regenerates or edits them. | G12–G14, FR-26 |
| 8 | **Calm by default** | One accent color, one place for boldness: the draft. The interface recedes so the user's words stand out. | Frontend aesthetics guidance |

---

## 2. Information architecture

**Decided by the product owner, 22 Oct 2026** (replaces the 21 Oct layout).

**Left sidebar** (owner, 10 Dec 2026, after ScholarXIV; was flush with the page's edge from 30 Nov): a **floating card** on `--sidebar`, inset 8px from the page's top, left and bottom, with `--radius-panel` corners, a `--line` border and `--shadow-card`. Top to bottom:
- the wordmark on the left; the bell (while something needs you) and the **theme toggle** (a moon in light mode, a sun in dark: the icon shows where a click takes you) on the right;
- **Workspace** (a small heading): **New chat** (an action, so it never shows as the current page); **Search**, which opens Go to anything (its ⌘K shows on hover); **Drafts**, which opens to **X, LinkedIn and Telegram listed under it, one row each with its logo and name** (beta feedback, 10 Dec 2026), each a list of that platform's drafts, open or shut remembered per browser; and **Calendar**. Rows are 40px. The current page's row is tinted and semibold, never colour alone;
- **Chats**, its own section (a small heading; no refresh button, owner 11 Dec 2026: the list updates itself), under the workspace. Workspace and Chats scroll together as one list between the fixed wordmark row and the fixed profile row, so an open Drafts pushes the chats down instead of squeezing them (owner, 10 Dec 2026, like ScholarXIV): your five most recent chats, pinned first, then newest first, so a chat you just started shows up at once (a long name fades out before the row's end, never "…"; each row has a ⋯ with the chat's actions, shown on hover, on the open chat and while its menu is open with a mouse, always on a touch screen (owner, 6 Dec 2026)); **All chats** → `/chats` and **Archived n** sit at its end. A chat's actions are also on its title (6 Dec 2026, product owner): the chat's name sits at the top of the chat, in the top bar on wide screens and in the phone's header, with a ⌄; tapping it opens Rename (edit in place), Regenerate title, Pin/Unpin, Archive and Delete (asks first; approved and scheduled drafts stay) (FR-55);
- at the foot: **your avatar, name and "Profile & settings"** as one plain row (tinted on hover) → Profile.

**Page headings line up with the page (16 Dec 2026).** A page's heading in the top bar starts on the same line as its content, and moves right only when the page is too narrow to clear the fold button. Disclosure arrows, back arrows and checkmarks use the icon set, not ›, ← or ✓ glyphs. **The fold button sits outside the card**, first in the top bar (a panel icon, "Collapse sidebar" / "Expand sidebar"). Collapsed, the card is a 64px **icon rail** (72px with its inset): the logo mark and the bell on top, then New chat, Search, Chats, Drafts and Calendar as icons with tooltips, the avatar at the foot; no theme toggle (it's in Go to anything). The phone's ☰ menu has the theme beside its ✕ at the top, the same place as the desktop card. **Its width is yours:** drag the sidebar's right edge (or focus it and use ←/→, Shift for bigger steps, Home/End) between 208 and 420px; a double-click resets 260px; dragging far past the minimum collapses it to the rail. Remembered per browser.

**Top bar** (29 Nov 2026, after claude.ai): from 768px up, the content column starts with a fixed 64px bar on `--paper`. Each page puts its **own bold heading and its controls** in it (`<PageBar>`): Calendar with its week arrows and Today/Week, the platform's drafts, Past check-ins (Profile floats instead, §4.4). The heading is said once and lines up with the page's column, and the page starts right under it with no empty band. A chat shows its title there. The bar never draws a line under itself (owner, 30 Nov 2026); sticky parts of a page sit below it, and the page never bounces past its top or bottom. On a phone the heading sits at the top of the page, under the phone's header. **Every app page builds its header with `<PageHeader>`** (`components/PageHeader.tsx`, 14 Dec 2026, audit P2-1): the title as the page's one h1 (`--text-xl`, 600), controls beside it, one optional action on the right (a `Button`), and an optional muted subtitle (`--text-sm`) in the page under the bar. Chats, Past check-ins, Drafts, Calendar, Import, System status and Admin use it; New chat keeps its centred question and a chat its title, and Profile floats with its own title row.

**Notifications** (a post is due now, today's check-in reminder) and **Missed** (approved posts whose time passed without "Posted", each with Send now and Change time) open from a **bell** in the sidebar header, or the phone's top bar, at every width. *(Changed 21 Nov 2026: the right sidebar is gone, so the chat canvas keeps its room; the bell shows only when something needs you.)* The bell and its count are neutral (ink, and a `--primary` badge), never amber (30 Nov 2026).

**Notification center (30 Nov 2026, redesigned after the owner's reference the same day):** the bell opens a side panel, 360px from 640px up and full width on a phone, compact (owner, 30 Nov 2026: 12–14px type, nothing bold, small logos and 32px buttons; only the "Notifications" title stays large; touch screens still get 44px buttons), sliding in over 200ms (none with reduced motion); focus goes to the panel, not its first button. Top: a bell and "Notifications"; **All (n)** and **Unread (n)** as a pill switch, and **Mark all as read**. Then, from real data only (`GET /me/notifications` and `GET /drafts`): **Today** (the check-in reminder, Write it); **Needs attention (n)**: posts the bot couldn't send ("Couldn't post", the only red: a faint red card and pill; Retry when the bot can post, otherwise Send now), then missed and due-now posts; **Upcoming (n)**: approved posts in the next 7 days, five then "Show n more"; **Completed (n)**: posted in the last 24 hours. Each card: the platform logo in a circle, "Telegram · Sat 13:11", a status pill (word and icon; neutral except failures, never amber or green), the post's first line in bold, one sentence from real data ("Not marked as posted yet · 2 days late", "Scheduled for tomorrow at 13:06.", "Scheduled for Wed at 16:49.", "The bot couldn't post it: …"), then actions on one row: **Send now**, **Change time** and **Open draft →** for posts that need you; **Edit** and **Change time** for upcoming ones; **View draft →** for completed ones. Its ⋯ menu has Mark as read / unread and, for upcoming posts, **Unschedule** (asks first; it stays approved with no time). **Read is remembered in this browser only** (the API has no read state): using a card's action, its menu or Mark all as read marks it read; read never hides anything from All. The bell's number counts unread items that need you; the bell itself stays while anything needs you. Send now and Retry show a turning ring and "Posting…" and can't be pressed twice; the result is said in place ("Copied.", "Posted to …", or the error), and moves are announced to screen readers. At the foot, **Notification settings** opens the reminders in Profile. With nothing: "You're all caught up" ("Nothing unread" on Unread).

**Admin** (admins only, FR-57, §4.8) ends Workspace, after Calendar, in the sidebar and the phone's ☰. **Send feedback moved to Profile → Feedback (17 Dec 2026)**; it shared that slot with Admin from 14 Dec. When the team has replied, your avatar at the foot gets a dot and the line under your name reads "New reply to your feedback" instead of "Profile & settings"; it opens Profile → Feedback.

**Credit (owners, 30 Nov 2026):** "Built by Fetehadin.com and nezira.work" (`BuiltBy`, each name linking to its site in a new tab) appears only in the formal places: the homepage footer, the Privacy · Terms line under the log-in and sign-up pages, the foot of `/try` (alone: no Privacy · Terms there, owner 7 Dec 2026), the foot of the Privacy and Terms pages, and the foot of Profile → Account; the page's `<meta name="author">` names both. Never inside the working screens.

On mobile there is no tab bar (owner, 11 Dec 2026, like ChatGPT): everything is in the ☰ panel, so the message box sits right on the keyboard. The panel is 75% of the screen, at most 320px. From the top: **New chat** (the dark full-width button), the three apps' drafts, Calendar, Admin (admins only), then Chats (the list scrolls); at the foot your avatar, name and "Profile & settings" on the left (owner, 11 Dec 2026).

| Place | Purpose | Requirements |
|---|---|---|
| **Chat board** (home, `/` and `/chat/:id`) | "What did you do today?" → pick platforms in the box → Write drafts (or Save check-in) → a draft card per platform in the thread → talk to it until it's right → Approve → pick a day → it's on the calendar | FR-6, FR-7, FR-8, FR-10, FR-40, FR-45, FR-46 |
| **Chats** (`/chats`, 30 Nov 2026) | Every chat in one place: search by title (every typed word, any order), **All** and **Archived** tabs, each row with its platforms, "Edited" time and an always-visible ⋯ (ink, not muted, 6 Dec 2026) with the same actions as the chat's title. It lists the 50 most recent chats the API returns and says so at the cap | FR-46, FR-55 |
| **Drafts** (`/drafts/:platform`) | One platform's drafts by status; each card has Approve (a draft) or Change time and Send now (approved), and Discard; Edit opens its thread | FR-10, FR-11, FR-12 |
| **Calendar** | Your plan: Today and Week; "Your plan this week" (posts a week per platform); "Needs you" for due and missed posts; drag to reschedule; Edit opens the thread | FR-13, FR-35, FR-54 |
| **Homepage** (logged out, `/`) | What Voxlace is, then the guest box as a live demo; see §4.6 | FR-47, FR-50 |
| **Profile** (avatar) | Everything about you, all editable: about you, work and facts, resume and portfolio, timing per platform (International or Local, region chips) and the hours you can post, voice and posts per platform, reminders, Telegram channel name, usage, export and delete | FR-1, FR-5, FR-17, FR-18, FR-20–FR-26, FR-30, FR-33, FR-38, FR-42 |

There's no separate editor page any more: a draft is edited in its thread. `/drafts/:id` opens the thread with that card in focus, so every draft keeps a shareable URL.

---

## 3. Core flows

### First run: from sign-up to first draft in under 5 minutes

**Sign-up and log-in pages (7 Dec 2026, product owner):** email and password first with the main button (**Create account** / **Log in**), then an "or" line and Google's own button under it, the usual place right after the main action. Google draws that button (GIS, FR-27), so only its preset styles exist; we use its white **outline** style with the plain coloured G in both themes (the dark style puts the G in a white circle on grey). On sign-up the terms line sits under both, since it covers both.

Activation is a success metric (SRS §9), so onboarding asks nothing before the first draft. It teaches instead: people skip the homepage, so the three ideas are said once after sign-up and again where they happen (7 Dec 2026; §4.5).

```mermaid
flowchart LR
    A[Sign up<br/>email or Google] --> B[Invite code<br/>invite-only only]
    B --> C[Privacy notice<br/>leads with what you get]
    C --> D[How Voxlace works<br/>3 cards, once, Skip]
    D --> E[First chat<br/>one line → a draft per app]
    E --> F[Draft says General style<br/>Import your posts]
    F --> G[Import, questions,<br/>the rest in Profile]
```

- All three apps start picked (or the ones used on `/try`), and a guest's drafts move into the new account.
- Nothing is asked first. The voice card under the first drafts offers **Import your posts** and two questions.
- The export how-to opens beside the upload box: steps, screenshots and "takes about a day" for LinkedIn.

### Daily loop

```mermaid
flowchart LR
    A[Chat: what did you do today?] --> B[Pick platforms → Write drafts]
    B --> C[A draft card per platform]
    C --> D[Reply to a card: a new full card]
    D --> E{Ready?}
    E -->|Not yet| D
    E -->|Yes| F[Approve → pick a day]
    F --> G[App picks the best hour<br/>you can change it]
    G --> H[Calendar]
    H --> I[Due: notification<br/>copy + open the platform]
    I --> J[Posted]
```

---

## 4. Screen specs

Wireframes show layout and hierarchy, not final styling.

### 4.1 Chat board (home)

**New chat, 30 Nov 2026 (product owner):** the heading is **"Every day has a story."** with "Let's turn yours into something worth sharing." under it; the box's label is "What happened today?" (for screen readers) and its placeholder "Tell Voxlace what happened today…". Picked platforms sit on a tinted circle with a small check badge at the top right (16 Dec 2026, critique F12: the dot under it was easy to miss); unpicked ones are faded logos in a dashed ring. The main button says what Enter writes: "Write a Telegram draft", "Write 2 drafts" ("Write" on phones, with the full name for screen readers), and a turning ring while it saves. A quiet line inside the box names the platforms ("For Telegram and X") and the keys, or says "Pick at least one platform." Options adds **Your X / LinkedIn / Telegram voice**, which opens that platform's voice card in Profile. Nothing sits under the starters (owner, 14 Dec 2026: the Recent drafts and Recent chats folds are gone); drafts and chats are in the sidebar and the phone's ☰.

**New chat on phones, 6 Dec 2026 (product owner, after research on thumb reach):** minimal. The heading sits in the middle of the screen and the box at the bottom, right on the keyboard, where the thumb reaches. **The box (11 Dec 2026, like ChatGPT)** starts one line tall with the mic, the paperclip and the main button beside the text; once the text needs a second line it grows and the buttons move under it, until the box is empty again. The app logos get their own row at the top of the box (logos only, no names); a picked one sits on a soft wash of its own colour with the dot, an unpicked one is grey. The box's placeholder is "What happened today?", and its bottom row has only the mic, the paperclip and the main button: no Options. Above the box, one row of idea buttons you swipe sideways: **GitHub · Thu 19 Nov** first when there's recent work (it fills the box with that day), then Quote, Fact, Resource, Tip; it and the heading step aside once you type. No recent drafts and no profession starter on phones. **Saving a check-in (owner, 11 Dec 2026; was "a chat always writes drafts", 6 Dec):** with no app picked, the main button reads **Save check-in** ("Save" on phones), with "Saves a check-in. Pick X, LinkedIn or Telegram to write drafts too." under the box; it opens a new chat on that check-in, with Write drafts ready. Typing **`/save`** before the text does the same whatever is picked ("/" lists it). Options has no Save entry. Past check-ins is no longer in the ☰ menu, Options or under Recent drafts; the page stays at `/checkins`, reached from search. The phone header has **☰** on the left: a panel from the left with the theme toggle beside its ✕ at the top (10 Dec 2026), then X drafts · LinkedIn drafts · Telegram drafts · Calendar, your five latest chats and All chats (the list scrolls), and at the foot **New chat** beside your avatar → Profile (11 Dec 2026, like ChatGPT); it closes when you go somewhere. The Drafts page also has X · LinkedIn · Telegram chips under its title on phones, to switch apps. In a chat, the header shows the chat's title and its menu instead of the wordmark. Wide screens keep their layout, with the same colour wash on picked logos.

**Changed 21 Nov 2026 (product owner): a canvas, not an endless thread.** (From 6 Dec 2026 the canvas is for screens 1280px and wider only; narrower, the chat is one conversation where each new version appears under the message that asked for it: see "Every change is a new version" below.) The new chat is one question and one box: Enter writes drafts for the platforms picked as chips inside the box (remembered), Shift+Enter is a new line, Options holds each platform's voice, and "/" lists commands (`/x`, `/linkedin`, `/telegram`, `/all`; `/save` and "Save as a check-in" were removed 6 Dec 2026: a chat always writes drafts). Starters under the box follow the user's profession. A chat then shows the check-in, the history (older versions folded, the user's notes) and the message box on the left, and the **draft panel** on the right from 1280px (stacked under the check-in below that): one tab per platform in a fixed order (X, LinkedIn, Telegram; changed 14 Dec 2026, audit P2-3), the newest version open, with one-click changes under the text: **Shorter · Punchier · Another version · More ▾**, with More casual, Add a hook and Translate → (a language submenu) in More, and Undo once there is an earlier version (16 Dec 2026, critique F29: seven chips under every draft was too many; the trial page and the slash commands use the same changes, `lib/quickChanges.ts`), Preview and Edit as icon buttons, and one primary action (Approve, then the hand-off). "+" writes for a platform the chat doesn't have yet. The wireframe below is the earlier thread, kept for its card contents.

```
┌────────────┐                                                         ┌──────────────┐
│ Voxlace ☾  │   What did you do today?                                │ Notifications│
│ + New chat │   ┌──────────────────────────────────────────────────┐  │ X post due   │
│ Chat       │   │ Finished the Telegram importer, 412 posts in…    │  │  now · Open  │
│  Today's…  │   │                              [Write 3 drafts]    │  │              │
│  Importer… │   └──────────────────────────────────────────────────┘  │ Missed       │
│ Drafts ▾   │                                                         │ LinkedIn ·   │
│  X         │   You  Finished the Telegram importer…                  │ Tue 09:00    │
│  LinkedIn  │   ┌ X draft · v1 ─────────────────────── AI draft ┐     │ [Send now]   │
│  Telegram  │   │ Small win today: the Telegram importer works…  │     │ [Change time]│
│ Calendar   │   │ 238 / 280   [Approve] [Copy] [Make a LinkedIn…]│     └──────────────┘
│            │   └────────────────────────────────────────────────┘
│ (F) Fete   │   ┌ Replying to: X draft ✕ ─ Tell it what to change… ─ [Send] ┐
└────────────┘   └────────────────────────────────────────────────────────────┘
```

- **Write drafts** posts one card per platform picked in the box (the toggles remember the last choice); **Save check-in** keeps it without drafts. *(Replaces the earlier Save / Generate buttons and the "Which platforms?" question in the thread.)*
- **Cards are the drafts.** A card shows the platform, version, the draft text, the length counter and "AI draft". Click a card to reply to it: the box shows **Replying to: X draft**. With one draft in the thread, replies go to it.
- **Every change is a new version under the message that asked for it (6 Dec 2026, product owner), like ChatGPT's answers.** Below 1280px the chat is one conversation: the check-in, then every message and version in order. Only each draft's newest version is a full, live card (Approve, Approve and send, the quick changes); older ones fold to one line ("Telegram draft · v2 · Small win today…") with Restore. Your typed change shows at once as your message, with the "Writing…" card under it, and the page scrolls there; the new version takes its place. Quick changes leave their note too ("Shorter", "Another version", "Translate into Amharic"), and so do Restore ("Restored v1"), Undo and a hand edit ("Edited by you"): each adds its new version at the bottom, nothing is reordered or deleted. If you scrolled up to read, a **↓ New version** pill waits above the box instead of moving the page. With two or more drafts, **Replying to: [logo] ▾** above the box says which one the box changes; it follows the draft you last tapped or changed. The chat opens at its newest version. From 1280px the canvas stays: the panel shows the newest version and the chat column keeps one line for it ("X draft · v4 · Edited by you"). A question from the assistant appears as a plain message.
- **Two drafts for one platform (14 Dec 2026, audit P2-3).** Editing the check-in can leave a chat with two X drafts. They share the X tab, which shows a small count ("2"); inside it a row of chips, oldest first, picks between them: **Draft 1 · Thu 12:00**, **Draft 2 · Thu 14:30** (the time each was written, in your time zone; an approved or posted one adds its status). The pressed chip is the draft shown, the one Approve and the message box act on, and going back to the tab reopens the one you had. History, the folded versions and **Replying to** name them the same way: "X draft 2 · Thu 14:30 · v1" with its first words (the number, counted over all the chat's drafts, tells apart two written in the same minute). A platform with one draft shows no chips and no time.
- **Editing the check-in writes again (beta feedback, 10 Dec 2026).** Once a chat has drafts, the check-in's edit button saves with **Save and write new drafts**: the edited text writes a new version for each platform the chat already has, so the answer below it follows the change. Drafts made before stay as older versions. Saving unchanged text just closes the box.
- **The box understands what you meant (6 Dec 2026, product owner).** A change makes a new version; "Make a LinkedIn version" makes that draft (like ⋯ → Make a LinkedIn version, with your words in the chat); a question about the post or Voxlace ("where is the output?", "why these hashtags?") gets a short answer and no new version, on approved and posted posts too; anything else gets one line, "I can only help with this post. Tell me what to change, or ask me about it.", never a made-up answer. On a posted draft the box says "Ask about the posted X draft…".
- **Quick changes** (Shorter, Punchier, More casual, Add a hook) sit above the box when a card is selected. Selecting a sentence in a card scopes the next change to it.
- **Approve and send (3 Dec 2026, product owner; named "Post now" until 16 Dec 2026, renamed because it read like Send now):** beside Approve on a draft, **Approve and send** approves it with no time and sends it in the same click (X's post box, LinkedIn copy and open, Telegram copy and open, or the bot posts it when connected); the click is the approval (rule 4), then the usual "Did you post it?". The tab opens inside the click so no pop-up blocker stops it.
- **The line under the new-chat box is gone (3 Dec 2026):** the platform logos already say who it's for and the send button's tooltip gives the keys; it only appears to say "Pick at least one platform."
- **Telegram shows Connected by checking (3 Dec 2026):** Telegram only tells the bot "you were made an admin" at that moment, so a bot added before the account was linked never connected. Profile → Connections → Telegram now asks Telegram itself: with the channel's @name (the saved one is checked once when the page opens; **Check connection** checks again), Voxlace confirms the bot is an admin there and the user is too, then shows **Connected to <channel>**. Otherwise it says what's missing ("@VoxlaceBot isn't an admin of FeteScript yet…").
- **Card actions:** Approve and Approve and send on a draft; **Send now** on an approved card (nothing is handed off before Approve, CLAUDE.md rule 4; with the Telegram bot connected the bot sends it, and the tooltip says so). Approve opens one date-and-time field, with a box above it that also takes a typed time ("wed 2pm", "tomorrow 18:00", "in 2 hours") and repeats it in words before approving (FR-52) ("Approve for this time"; Change time uses the same field, no day chips or reasons), approving says "The bot posts it to <channel> at that time.", the approved card reads "Posts to <channel> Tue 18:00", and a send the bot couldn't make reads "The bot couldn't post it: <reason>" (FR-36, ADR 0001, 24 Nov 2026). Connect it in Profile → Connections → Telegram: Connect Telegram (opens the bot with a one-time link), then "Add @VoxlaceBot to your channel" (Telegram's channel picker with the rights filled in); the page updates by itself, and "Didn't work? Add the bot as an admin by hand" is always shown; ⋯ → Make an X / LinkedIn / Telegram version (a new card, FR-40), Edit by hand, Discard.
- **Fix mistakes after you edit (6 Dec 2026, product owner).** Save edit sends your words through a check that fixes only spelling, grammar, punctuation and spacing: it never rewords, never adds or removes a point, hashtag, @mention or link, never changes a number or the language, and never shortens (the app checks this too and keeps your words if a fix breaks a rule). While it works the button reads "Checking for mistakes…". The one new version reads **"Edited by you · Fixed 2 mistakes"** with **Show changes** (each fix: the old words struck through, the new ones in bold) and **Undo fixes** (your exact words come back in the same version). Nothing to fix: "Edited by you · No mistakes found". At the daily limit your words save as typed with "Couldn't check for mistakes: daily limit reached."; with the AI down, "Couldn't check for mistakes right now. Your words are saved as you wrote them." Profile → Voice & posts → **Your edits** → "Fix mistakes after I edit" (on by default) turns it off for people who break the rules on purpose.
- **Approved posts (6 Dec 2026, product owner; replaces the 28 Nov rule that an edit kept it approved):** Edit by hand still works, but saving it moves the post **back to drafts** ("Saving moves it back to drafts, so you approve the new text."): only text you approved goes out (rule 4). The time is kept: the card says "You changed it after approving. Approve it again to keep Tue 18:00." with **Approve for Tue 18:00** (one tap) and **Pick another time**. Until then the bot doesn't post it and it's off the calendar. Asking the AI for a change to an approved post answers above the box: "It's approved for Tue 18:00. Changing it moves it back to drafts, so you'll approve it again." with **Move to drafts and change it** and **Keep it approved**. AI changes (the quick changes, Translate, Another version) and Undo are drafts-only, so they're hidden on an approved card: they'd make text you haven't approved (rule 4). The top bar has **Copy text** (an icon beside Preview and Edit) on every draft, approved and posted card (drafts too since 29 Nov 2026, product owner: copying the text isn't a hand-off; **Send now**, which copies and opens the platform, still waits for Approve, rule 4), off when the text is over the limit.
- **When writing finishes elsewhere (28 Nov 2026, like Claude):** on another page in Voxlace, a notice at the bottom right says "Your drafts are ready" with **Open** (at the top on a phone, clear of the box); in another tab, the title reads "✓ Drafts ready · Voxlace" until you come back, plus a desktop notification if you allowed it. The writing card's long-wait line says you can leave and offers **Notify me when it's done**, which asks the browser once (browsers only ask after a click).
- **Approve** asks in place: "Which day?" (the next seven days as chips, plus a date). The app answers with the hour it picked and why: "Tue 18:00 · 70% of your audience (Addis Ababa) is off work · Telegram's evening peak" with **Change time**. Then the card shows "Approved · on your calendar".
- **Attachments (FR-58, ADR 0003, 3 Dec 2026, product owner):** a paperclip button in the message box, left of Options, plus dragging a file onto the box or pasting one. Each file shows under the text as a small card (thumbnail or file icon, name, ✕) with an **AI reads this** chip, on by default. Without an own key, only one picture up to 2 MB can be read; otherwise the chip says why ("Add your own key to let the AI read videos", "Your AI can't read PDFs"). On a draft card the files preview as the platform shows them: a picture grid like X's, a video's first frame, or a PDF's first page. Each has Copy (pictures) and Download. On another device: "Added on another device", in the muted colour. A video or PDF shows one quiet line once: "Videos and PDFs can hold your location. Check before posting."
- An empty thread shows starter ideas under the box: one quiet row, the profession's starter, and under it "Write about your GitHub work on Thu 19 Nov" only when there is recent GitHub work (FR-59, 5 Dec 2026).
- **Idea starters (FR-61).** In the same row, after the profession's starter: the user's 4 idea chips (Quote · Fact · Resource · Tip by default) and up to 2 of their own, as plain text chips after a thin divider (16 Dec 2026: no sparkle; an icon on every chip read as AI decoration). One tap writes the post for the picked platforms and opens its chat ("Writing your post…" while it works). The chat's first line is the starter; after the draft, a quiet line: "I wrote your take for you. Edit it so it sounds like you." and what to check. Profile → Voice & posts → Idea starters: the 8 built-ins as toggle chips (4 at most; the others wait, disabled), two inputs "Your own starter 1/2", and Save starters. The guest page adds Quote and Fact.
- **Ask instead of guessing (FR-59).** A check-in too thin to write from gets one question in the chat (the nib, then the question), a box "Your answer" whose button says "Write drafts", and a row: "Use GitHub · Thu 19 Nov" for each recent day, then "Write from my profile anyway".
- **Voice input (FR-60).** The new-chat box and "Ask for a change" have a microphone beside the paperclip (tooltip "Speak instead of typing"). Recording, it becomes a pill with a red dot, the time ("0:42") and Stop; at 2:00 it stops by itself. Then "Writing it down…" with a spinner, and the words join the box after anything typed. A note under the text says when to check it ("Transcribed with a backup. Check the Amharic.") or what went wrong. No button where the browser can't record; none for guests.

### 4.2 Drafts

- The sidebar's Drafts opens to X · LinkedIn · Telegram; each opens `/drafts/:platform`.
- Status tabs: Drafts · Approved · Posted · Discarded.
- Each card: first lines, status, scheduled time. Icons along the bottom: **Change time** (pick a day; the hour is picked for you), **Send now** on approved posts only (copies the text and opens X / LinkedIn / your Telegram channel, then asks "Did you post it?" → Posted; a draft shows Approve in its place); with the Telegram bot connected and allowed to post, Send now on a Telegram post has the bot send it, here, in the chat, on the calendar and in the bell, and it's Posted with nothing to ask (FR-36, 24 Nov 2026; the button keeps the name Send now, its tooltip says "The bot posts it to <channel>"), **Discard** (moves it to Discarded with Undo; the same verb as the chat's ⋯ menu, §8; Discarded has Restore and "Delete forever"). **Edit** opens the thread.

### 4.3 Calendar

**Changed 3 Dec 2026 (FR-54): the weekly plan.** On this week (Today or Week), under the header, "Your plan this week" lists each planned platform as its logo, "2 of 3 posted" and a short bar (semibold when the target is reached), with **Edit plan** at the end. With no plan set there is only a quiet "Plan your week" link. Both open one editor: per platform, a number box you can type into with a − and + beside it (plain grey squares, no outline; owner, 6 Dec 2026). A tap saves at once; a typed number saves on leaving the box or Enter; 0 or empty = no plan; no real top limit (the API stops at 9,999). A small box on wide screens, a sheet from the bottom on a phone, which doesn't open the keyboard by itself. "Saving…" then "Saved" under the rows. Later weeks don't show it.

**Changed 27 Nov 2026 (product owner, after a grilling session): the calendar is your plan, nothing else.** It answers one question: which post goes out on which platform, and when. No best-hours row or shading (the hour is picked on Approve, and timing lives in Profile), no month or day view, no platform filter.

- **Header:** "This week · 23 – 29 Nov" (or "Next week", or the dates), ‹ › and a **Today | Week** switch (the arrows are the app's chevron icon, not text glyphs; 16 Dec 2026). Weeks start on Monday and go **forward only**: ‹ is off on this week, and an earlier date in the address opens this week.
- **On a phone (6 Dec 2026):** "Calendar" and the Today | Week switch share the first row; the date ("Today · Sun, Dec 6") sits on its own line under them. An open post's actions are one row of pills (**Send now**, **Change time**, **Posted**) with **Edit** and **Back to drafts** as quiet text buttons after them, so a narrow card never leaves one button alone on the right.
- **Needs you:** due and missed posts (from `GET /me/notifications`), each with **Send now** and **Change time**. Shown only when something needs you. A missed post stays here until it is posted, moved or sent back to drafts, also after its week ends.
- **Week** (opens first on screens 1024px and wider; narrower screens get the week as a list by day): seven day columns, **twelve two-hour rows** (00:00 to 22:00), **fitted to the screen** (29 Nov 2026, product owner): the rows share the height left under the header, so the whole day shows at once with no scrolling inside the grid. In short rows (under ~92px) a post is one line: logo, time and its state as an icon (the words show only when the card is wide enough; the full post and actions open on click). Rows never go below 44px: a very short window scrolls the grid instead and opens on the 06:00 row. Several posts in one slot scroll inside that cell. Today's column is tinted and a red line marks now. Posts in the same cell stack in time order.
- **A post card:** its platform's logo, a left edge in the platform's colour (`--color-linkedin`, `--color-telegram`, `--ink` for X), the time, two lines of text and its state in words and an icon: Due now, Missed, Posted, or Bot sends (a Telegram post the bot sends by itself, ADR 0001).
- **Drag** a post with a mouse, or with touch from its grip: dropped on the same row of another day it keeps its exact time; on another row it starts at that row's hour. A slot that has passed is refused. Every post also has **Change time** (WCAG 2.5.7).
- **Posted** posts stay in their week, faded, and don't move; they leave when the week is over. Drafts that aren't approved never show.
- **Click a post** for its full text and **Send now** (once due or missed), **Change time**, **Edit** (its chat), **Back to drafts** and **Posted**.
- **Today** (opens first on a phone): today's posts as a list in time order, each in full with its actions in view.
- **Phone week:** a list by day, no dragging; Change time moves a post.
- **Empty:** "Nothing planned this week." (or today) with **Write a post**.
- Times are in the user's zone; the views load only their visible range.

### 4.4 Profile

**Changed 5 Dec 2026 (FR-18): a summary card you can trust.** Projects have a **Finished** status beside Idea, Building, Live and Paused. After "Write it from my answers", any name the card has that your answers don't shows under it in a `--sunken` box: "Check these names: Acme. They aren't in your answers, so edit or remove them if they're wrong." A card written more than 60 days ago shows one plain line under the intro: "This card is over two months old. Check it still says what you do now, or rewrite it from your answers."

**Changed 3 Dec 2026 (product owner, FR-16): Timing replaces Audience & timing.** The tab is called **Timing**. Each platform has one card: an International · Local switch that Voxlace sets from the language of the posts ("Voxlace picked this from the language of your posts", or "Let Voxlace choose" once you switched it), a folded "Choose regions" with five chips by clock (International only; none = worldwide) and the best hours this week. Every tap saves; there is no Save button. Below the cards, "Hours you can post" folds away, then the check-in reminders. Who reads you is asked once, as chips in About you not per platform. No time-zone lists, places, shares, goals or posts per week. Old `?tab=audience` and `?tab=when` links open Timing.

**Changed 29 Nov 2026, later (product owner, like Claude's Settings window): Profile floats.** Opening Profile shows a floating window over the page you were on, with the page dimmed behind it: a title row ("Profile" and your email, a Close button), the sections on the left and the open one on the right, each scrolling on its own. Close, Escape or a click outside goes back to that page. It still has its own address (`/profile?tab=…`), so links and bookmarks open it; opened directly, New chat sits behind it. A phone gets it full screen with a row of pills.

**Changed 29 Nov 2026 (product owner, like Claude's settings): one settings panel.** On a computer, Profile is a single rounded panel the height of the window: a title bar ("Profile" and your email, a line under it), the sections in a compact list on the left (icon + name; About you · Timing · Voice & posts, a divider, Connections · Account · Feedback (17 Dec 2026); the open one on a `--sunken` fill, no ring), and the open section on the right under its name, each side scrolling on its own. The strength card sits at the top of About you only. On a phone it's the plain page with a row of pills that scrolls sideways (the open one filled `--primary`). Arrow keys move between sections (Radix tabs, vertical on a computer). While a section loads it shows grey placeholder bars in its shape, never the word "Loading…".

**Changed 21 Nov 2026: five tabs, optional things folded.** About you (the basics open: profession, what you're working on, what you're getting better at; the other groups, projects, language and resume fold away and say how many answers are filled) · Audience & timing (with check-in reminders) · Voice & posts · **Connections** (free AI key, Telegram channel, GitHub, which is open only for developers) · Account. Old tab links (`?tab=ai`, `github`, `resume`, `when`) open the new tab at the right section. The list below is the earlier tab set, kept for what each holds.

Tabs: **About you** (role, experience, discipline, your time zone, language), **Work** (projects with name, one line and link; stack; focus areas; facts the AI may use), **Resume & portfolio** (upload a PDF/DOCX, enter a URL, review the cleaned text before it's used), **Audience** (per platform: profession, places with shares on a time-zone search, goal, posts per week, and a preview of the best hours), **When you post** (posting window, days off, reminders), **Voice & posts** (per platform: voice card, stats, pin/exclude, import, Telegram channel name), **Account** (usage, export, delete).

### 4.5 First run

**Changed 21 Nov 2026 (product owner): one question, then a draft.** After sign-up, the invite step (invite-only only) and the privacy step (it leads with what you get: "Voxlace writes posts that sound like you"), a new account sees **How Voxlace works** once (7 Dec 2026, `/welcome`): three cards, each a small picture and two lines: *Say what you did today* (one line → a draft per app), *It learns your voice* (the export is read once and deleted; until then, a general style), *You approve every post* (where each app's post goes). Next, Back and Skip (→, ← and Esc work too); where you are shows as the homepage's thread, a dot per card filled up to the current one, with "1 of 3" beside it; the pictures show whole sentences, never cut with "…"; the last card offers **Write my first post** and **Import my posts first**. "New" means no role and no chats, judged before a guest's drafts move in, so a guest who signs up sees it too, and their last card says **Open my drafts** (critique F1); it's remembered per account in the browser, and Profile → Account → **How Voxlace works** shows it again. Then it lands on "What did you do today?". Until the first chat, the line under the heading says how it works: "Write one line about your day. You get a draft for each app you pick. Nothing posts until you approve it." (7 Dec 2026; the motto returns after). Editing beats a blank page, so nothing is asked first. New accounts start with all three apps picked, or the apps they used on /try. App chips that are off show a dashed outline so they read as tappable. Until posts are imported, each draft's footer says "General style · Import your posts to sound like you". Under the first drafts, an optional card, "Make your drafts sound like you", leads with "Import your posts" and offers "Answer two questions" (what you do, why you post); "Not now" hides it for a week, and accounts that already have a role never see it. Everything else waits in Profile. The homepage's "How it works" and the intro share one list in one order (write, your voice, approve; critique F4). After Approve with a time, the card says in words what happens then, under "Planned for…": a reminder here and one tap to X or LinkedIn where you press Post, or "The bot posts it then" (critique F2). While that plan stands, the line above it is the homepage's thread: teal, ending in a filled dot (7 Dec 2026); a missed time or a bot error keeps the plain grey line.

### 4.6 Homepage (logged out)

**Redesigned 29 Nov 2026 by the product owner (after three prototypes; the product tour won, with the bento's two-column FAQ). Restyled 7 Dec 2026 as direction A, "the thread" (owner's pick of two mock-ups, run through the Unslop, Impeccable and Taste checks):** warm paper and ink, a serif for headlines, and one teal thread as the signature. A logged-out visitor at `/` gets a minimal product tour led by the motto. It answers, in order: what Voxlace does, how, where posts go, what it never does, questions. There is no writing box here: every call to action is **Try it free** (the guest box at `/try`) or **Create an account** (sign-up).

```
┌──────────────────────────────────────────────────────────────┐
│ voxlace   How it works  Questions          Log in [Try it free]│ sticky, paper, hairline
├──────────────────── the paper world (§5) ────────────────────┤
│ Drafts in your voice.          (check-in bubble)•             │ the motto in Newsreader
│ You approve every post.            ╰──╮                       │ 500, line 2 in --ink-2
│ Voxlace learns how you write…  [X draft]╰─╮                   │
│ [Try it free] [Create an account]      ╭─[LinkedIn draft]    │ the thread: one teal
│ No account needed to try. …  [Telegram draft]                │ line, check-in → drafts
│                              (Approved for Tue 09:00)        │ → the approved pill
├──────────────────────────────────────────────────────────────┤
│ How it works   ○───────────○───────────●  Step 1 · 2 · 3      │ the thread again; the
│ Where your posts go   one row per platform: logo, name, what   │ last dot is filled
│ Voxlace never   four promises, a short ink dash each, 2 cols   │
│ Questions   12, two columns of <details>, then a contact line  │
├──────────────────── --sidebar band ──────────────────────────┤
│ ──● What did you do today?   [Try it free] [Create an account] │
├──────────────────────────────────────────────────────────────┤
│ footer: wordmark, Built by, Privacy, Terms, Contact            │
└──────────────────────────────────────────────────────────────┘
```

- **The fold:** at 1280×800 the whole thread, ending at "Approved for Tue 09:00", shows without scrolling. Below 1024px the cards stack under the buttons and the thread runs straight down their left edge.
- **One bold thing:** the thread (`pages/Home/ThreadHero.tsx`). Everything else is quiet: Newsreader 500 for the h1 and h2s only, Inter 400 and 600 for the rest, left-aligned, hairline dividers, no gradients, glows or card grids. The thread is the only teal on the page besides the step labels: it appears in the hero, joins the three steps and opens the last band.
- **The thread draws itself once** (§10): the check-in types in, the line branches from it to each of the three drafts (all from the check-in at once, never one draft from another; no branch crosses text), then the Telegram draft is approved for a time (a `--thread` pill). The whole scene lands in about 1.9 s (16 Dec 2026), so the approval shows before a visitor scrolls. It is decorative (`aria-hidden`); its `<figcaption>` says what it shows. The drafts are written for the page, never a user's posts.
- **Honest by rule:** every sentence must match what the app does today, and changes in the same PR as the behaviour (`pages/Home/homeContent.ts`). No testimonials until there's real beta feedback; Amharic is named only once FR-56's test is done.
- **Prerendered:** the build writes the still, finished scene into `dist/index.html` (Google's branding check and search engines read it without JavaScript); `public/boot.js` clears it for logged-in visitors and other pages. For a logged-out visitor it stays: React adopts it as it is (hydration, 16 Dec 2026) instead of drawing it again, and `boot.js` starts the hero's motion on it from the first paint (`.home-moves`). That second paint was the phone's slowest moment (Lighthouse LCP 3.1 s).
- The header is sticky; `scroll-padding-top` keeps a focused control clear of it (WCAG 2.4.11).
- **Questions (11 Dec 2026, owner):** two independent columns, so an open answer pushes down only the questions under it and never leaves an empty block beside it; one answer is open at a time (`<details name="faq">`).
- **Contact (11 Dec 2026, owner):** Contact and the support address open a small **Contact us** dialog: Your email, Message, **Send message**. It goes to the support inbox through Resend (`POST /contact`) with the sender's address as Reply-To, then says "Sent. We'll reply to …". No mail app opens, nothing asks for a login. If it can't send (not set up, or Resend refused), the error offers **Copy our address instead** and the text stays. Without JavaScript it's a mailto link.
- **Footer:** the wordmark on the left, the credit centred, Privacy · Terms · Contact on the right (11 Dec 2026); stacked on phones.
- **Search (11 Dec 2026, owner):** the site's name is **Voxlace** (WebSite JSON-LD and `og:site_name`), the browser tab says just **Voxlace**, like other apps (owner, 14 Dec 2026; Privacy and Terms add their page name), and the description and link-preview title (`og:title`, "Voxlace: posts in your own voice") carry the words for search; each public page (`/`, `/try`, `/privacy`, `/terms`) names its own canonical URL and is in `sitemap.xml`; every other route (log-in, the app) says `noindex`.

**Try it free (`/try`, FR-47; landing-like since 11 Dec 2026, owner).** The guest box on its own page: a small header (the wordmark back home, Log in, Create an account). Until there are drafts, the rest sits in the middle of the screen in a 672px column: the thread's teal line and dot, the serif question **"What did you do today?"** (the page's h1; the box's label for screen readers), one line under it ("One line becomes a draft for X, LinkedIn and Telegram. No account needed, nothing saved on our server."), the box, and one row of ideas: three starters, then Quote and Fact written in one tap (FR-61); on phones the row swipes sideways. No role chips and no example card (removed 11 Dec 2026). Drafts appear under the box and the page then starts from the top. Only the credit sits at its foot. The sign-up page's "Try it without an account" opens `/try`.

- **Role buttons** (quiet text, not chips) change the starter chips and the example draft only; they don't save anything. The example card says "Example" and disappears once the visitor has a real draft.
- The box is the same `Composer` as the app (pill, platform chips inside, round send button).
- Under the box, one quiet line: "No account needed. Nothing you write is saved on our server." All three apps start picked, and the choice is remembered for the new account. Each guest draft says **General style** (a tooltip says what it means), with a line under it that it sounds like you once you import your posts. The general style is plain on purpose (16 Dec 2026): first person, no emoji, hashtags or exclamation marks unless the check-in asks, so the trial never sounds like every other AI tool. **Faster drafts (16 Dec 2026, critique F4):** the server writes the platforms side by side in one request, so all three arrive together in about the time of one (locally 4.4 s instead of 10.5 s). One request per platform was tried and dropped the same day: it used all three of a visitor's AI slots. While drafts are written a guest sees one status line for the whole request ("Writing your X, LinkedIn and Telegram drafts…"; after 20 s "Still writing. Keep this tab open"), one Stop (the box's), and no timed steps: a guest request isn't kept, so it never says "you can leave this page". Writing again after changing a draft asks first. Only the first card's Approve is filled.
- A guest draft's **Approve** button opens an explainer first: what Approve does for that app, "Nothing posts until you approve it, now or at a time you pick.", and **Create a free account to approve** (the draft comes with you) (7 Dec 2026).
- Writing shows the app's writing card per platform with **Stop** (§7); a guest's late answer after Stop is dropped, because nothing is saved.
- Logged in, `/try` opens the app.

### 4.8 Admin (`/admin`, FR-57)

**Added 6 Dec 2026 (product owner, after Hidl's admin panel):** the same layout as Hidl's, in Voxlace's own colours. Only admins see it; for anyone else `/admin` is a page that doesn't exist, and the API answers 404.

- **Where:** an **Admin** row with a shield icon at the end of the sidebar's Workspace list, and in the phone menu, for admins only. The top bar says "Admin" with the role in a small outlined pill on the right ("Admin" or "Super admin").
- **Tabs** under the bar, as a row of links in a thin bordered box (the current one tinted and semibold): **Overview · Users · Feedback · AI · Audit log · System**. New feedback shows as a red count on the Feedback tab and, on the Overview, a bordered banner "n new pieces of feedback waiting · Open the inbox →". PostHog analytics comes later.
- **Users:** a round search field ("Search by email"), "n accounts", then a table: email (a link, with an outlined **Admin** / **Super admin** badge and a soft red **Suspended** one), joined, last active (UTC), drafts, posted. **One person** (`/admin/users/:id`, "‹ All users" above): a panel of counts (chats, check-ins, their own posts, drafts · posted, this week, days active, AI calls, Telegram, GitHub) ending "Counts only. Admins never see what anyone wrote.", and beside it, **for super admins only**, three rows: **Admin access** (Make admin / Make super admin / Make regular admin / Remove admin, each asking first and saying what the role can do), **Suspend…** (a dialog with chips 1 day · 7 days · 30 days · Until I lift it, then a red Suspend; once suspended the row says until when and offers **Lift suspension**), and **Delete account** in red (asks first; says they could sign up again, so suspend to keep someone out). An admin can't be suspended or deleted (buttons disabled with "Remove their admin access first…"); your own account has no actions. A regular admin sees the counts and "Only a super admin can…".
- **Feedback inbox:** chips New · In progress · Resolved · Archived · All (New first). Each item is a bordered card: a kind pill (Bug in soft red, the others outlined), the sender's email (a link to their page), when, the page in mono, the message, then a Reply box ("they see it in Send feedback"), a status select and **Send reply** (on a new item a reply also marks it Resolved). Empty: "Nothing new. You're all caught up."
- **Feedback (every user, FR-64; Profile → Feedback since 17 Dec 2026, before that a megaphone row in the sidebar opening a dialog):** "A bug, an idea or anything else…", chips Bug · Idea · Praise · Other, a message box and **Send feedback**; it sends the page behind Profile. Sent, it says "Sent. Thank you, it's with the team." with **Send another**. Under it, "Your feedback": each earlier message with its date and status in words, and the team's reply in a bubble. Opening the section marks replies read; until then the Feedback tab shows a dot, and so does your avatar in the sidebar.
- **Suspended account:** instead of the app, "Your account is suspended", until when, that drafts are kept and nothing is posted meanwhile, the support address and Log out.
- **Overview:** stat cards, four across from 1024px and two on a phone, each a big number (`--text-2xl`, tabular) over what it counts and a small grey line. Groups: **People** (accounts, used it today, 7 days, 30 days), **Coming back** (returning, week-1 retention, drafts posted in 7 days), two 30-day charts (people each day, new accounts each day), **Made with Voxlace so far** (chats, drafts by platform, posted, check-ins), **Running it** (AI calls today, failed calls, the bot's failures, admins).
- **Charts:** plain bars in `--ink-2` at 45%, today's in `--ink` and named under it ("today (UTC)"), so it never rests on colour alone; each bar has its number as a tooltip, the chart has a one-sentence label for screen readers, and **Show as a table** opens every number. Days are UTC days.
- **Colour:** red only for something that needs you (failed AI calls, the bot couldn't post); green only for a System check that's fine, always with a check icon. No other colour.
- **AI:** chips 7 · 14 · 30 days (14 first), then stats (AI calls with people and guest calls, % answered with failures (red above 10%), % on people's own keys, models used), bar charts of calls and failed calls per day, and tables By model (provider:model in mono, calls, failed, median and slowest-5% time, tokens), By job (in words: "Writing drafts", "Chat titles") and Most common errors (the provider's words, in mono). Tables scroll sideways on a phone.
- **Audit log:** a table, newest first: when (your time zone), who, what in words ("Gave admin access (super admin)"), to whom, "(account deleted)" when it's gone.
- **System:** bordered groups (App, Sign-in and access, AI, Connections) of label → value rows, each with its setting's name in mono. Secrets say only Set or Not set; a missing required one is red with an alert icon and "(needs attention)" for screen readers.
- **Never anyone's words:** admins see counts, never post text, check-ins or prompts.

## 5. Visual direction

### Themes

| Theme | What it is | When |
|---|---|---|
| Light | White page, warm `#F8F8F7` sidebar, near-black primary (warm neutrals, 30 Nov 2026; an amber accent was tried and removed the same day) | Default when the system is light |
| Dark | Warm charcoal `#191817` page, `#201F1D` sidebar card (warmed 30 Nov 2026; was `#171717` / `#212121`); primary flips to off-white | Default when the system is dark |

- The toggle sits in the sidebar header and switches light ⇄ dark. It shows a **moon in light mode and a sun in dark mode**, and follows the system theme live until you choose one.
- The choice is saved per browser; the system preference is the first default.
- In code it's `<html data-theme="light|dark">`.

### Color tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#FFFFFF` | `#191817` | App background |
| `--surface` | `#FFFFFF` | `#191817` | Cards and panels (with a `--line` border) |
| `--sidebar` | `#F8F8F7` | `#201F1D` | Sidebar and the phone's ☰ panel |
| `--bubble` | `#F4F3F1` | `#2B2926` | The user's message bubble |
| `--composer` | `#FFFFFF` | `#1F1E1C` | The message box |
| `--sunken` | `#EDECE9` | `#2B2926` | Hover and current nav item, chips, status badges |
| `--line` | `#EAE9E6` | `#302E2B` | Dividers and card borders (decorative) |
| `--edge` | `#878580` | `#8E8A84` | Outlines of inputs and buttons (≥ 3:1) |
| `--ink` | `#171717` | `#EDEBE7` | Main text |
| `--ink-2` | `#5E5C58` | `#A9A59F` | Secondary text, meta lines, placeholders |
| `--primary` | `#171717` | `#F5F3EF` | **Primary buttons**, the send button, selected chips |
| `--on-primary` | `#FFFFFF` | `#171717` | Text on primary buttons |
| `--thread` | `#2B6B5B` | `#72C4AE` | The AI mark: "AI draft" label, links, and the thread (the public pages' signature line, and the line above an approved draft's plan while it stands, 7 Dec 2026). Never a card border or focus ring |
| `--signal` | `#171717` | `#EDEBE7` | Near the limit, "still learning", due now. **The text colour, never amber or orange** (owner, 30 Nov 2026): the icon and the words carry the warning, as they always had to (WCAG 1.4.1) |
| `--danger` | `#B42318` | `#F87171` | Over the limit, errors, missed, delete |
| `--danger-soft` | `#FEE4E2` | `#3A1D1B` | The background of an error box (`ErrorNote`) and a failure pill |
| `--success` | `#166534` | `#86EFAC` | **Things that go out or went well** (30 Nov 2026): Send now's text, Approved / Posted / Scheduled pills, confirmations ("Copied.", "Saved.") |
| `--success-soft` | `#DCFCE7` | `#163B25` | The light green fill of Send buttons and success pills (`--success-soft-hover` one step darker on hover) |
| `--color-linkedin` | `#0A66C2` | `#0A66C2` | LinkedIn's own blue: its logo and its calendar cards' edge |
| `--color-telegram` | `#26A5E4` | `#26A5E4` | Telegram's own blue: its logo and its calendar cards' edge |

**Platform logos (27 Nov 2026):** X, LinkedIn and Telegram are shown with their own published logos in their own colours (`PlatformMark`), never redrawn line icons: X's mark follows the text colour (it has no colour of its own), LinkedIn is the blue "in" square, Telegram the blue circle with the white plane. **The logo is the name (changed 27 Nov 2026 by the product owner):** wherever a platform is labelled (the composer's platform picker, draft tabs and cards, the calendar), the logo stands alone, with no chip background and no visible name. The name stays in a tooltip and for screen readers (`aria-label` or `sr-only`). In the composer, a picked platform is in full colour with a check badge; an unpicked one is grey and faded, so "picked" never rests on colour alone. Sentences still name the platform ("Make a LinkedIn version", "Write a Telegram draft", page headings).

**Contrast, all measured (WCAG 2.2 AA: 4.5:1 for text, 3:1 for UI parts), 30 Nov 2026:**

| Pair | Light | Dark |
|---|---|---|
| `--ink` on `--paper` / `--sidebar` / `--bubble` / `--sunken` | 17.9 / 16.9 / 16.2 / 15.2 | 14.9 / 13.8 / 12.2 / 12.2 |
| `--ink-2` on `--paper` / `--sidebar` / `--bubble` / `--sunken` | 6.7 / 6.3 / 6.0 / 5.7 | 7.2 / 6.7 / 5.9 / 5.9 |
| `--on-primary` on `--primary` (primary button) | 17.9 | 16.2 |
| `--thread` on `--paper` / `--sunken` | 6.3 / 5.3 | 8.6 / 7.1 |
| `--signal` on `--paper` / `--sunken` | 17.9 / 15.2 | 14.9 / 12.2 |
| `--success` on `--success-soft` / `--paper` | 6.5 / 7.1 | 8.9 / 12.6 |
| `--danger` on `--danger-soft` | 5.5 | 5.5 |
| `--danger` on `--paper` / `--bubble` | 6.6 / 5.9 | 6.4 / 5.2 |
| `--edge` on `--paper` / `--composer` (input outlines) | 3.5 / 3.5 | 5.2 / 4.9 |

**The paper world (7 Dec 2026, direction A "the thread").** The public pages set `data-world="paper"` on their outer element (the homepage, `/try`, log in, sign-up and reset, the invite and privacy steps, and How Voxlace works, each with a Newsreader h1), and the tokens above take warm values inside it. The app's own pages keep the neutrals. Light / dark: `--paper` `#F7F3EC` / `#181613`, `--surface` and `--composer` `#FFFDF9` / `#211E1A`, `--sunken` and `--bubble` `#ECE5D8` / `#2C2823`, `--sidebar` `#F1EBE1` / `#1D1A17` (the closing band), `--line` `#E8E1D5` / `#34302A`, `--edge` `#8A8173` / `#8F877B`, `--ink` `#1C1A17` / `#EFE9DF`, `--ink-2` `#5D564B` / `#B0A796`, `--primary` `#1C1A17` / `#F3EDE3`, `--on-primary` `#F7F3EC` / `#1C1A17`, `--thread` as in the app. Cards there use `shadow-card` (a warm, faint two-layer shadow). Measured: `--ink-2` on `--paper` 6.6:1 light, 7.6:1 dark; `--thread` on `--paper` 5.7:1 light, 8.8:1 dark (also the approved pill's text on teal); `--edge` on `--paper` 3.5:1 light, 5.1:1 dark. The thread itself is the signature: one 1.5px teal line from a check-in to an approved post, never decoration elsewhere.

### Type

| Role | Typeface | Fallback for Amharic (FR-24) | Notes |
|---|---|---|---|
| Everything: interface and the user's writing | **Inter** 400/600 (chosen 20 Nov 2026) | **Noto Sans Ethiopic** | One family, like ChatGPT. Sentence case. |
| Headlines on the public pages only (the paper world: h1 and h2) | **Newsreader** 500 (7 Dec 2026) | Noto Sans Ethiopic | `font-display`. Never body text, never inside the app |
| Code, keys, repo names | **JetBrains Mono** 400 | — | `font-mono`, and every `code` / `pre` / `kbd` by default |
| Platform previews | The platform's own system stack (+ Noto Sans Ethiopic) | same | So the preview looks like the real post |
| Numbers in counters | Inter with `tabular-nums` | — | Digits don't jump while typing |

Inter has no Ethiopic letters, so the browser takes each Amharic character from Noto Sans Ethiopic, named right after it. All four fonts are OFL-licensed and **self-hosted** through `@fontsource` packages, so user pages make no third-party font requests.

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 13px | Meta lines, badges, hints, sidebar section titles |
| `--text-sm` | 14px | Buttons, navigation, labels |
| `--text-md` | 16px | Interface body **and the user's writing** (messages, drafts, check-ins), line-height 1.65 |
| `--text-lg` | 18px | Sidebar wordmark |
| `--text-xl` | 22px | Chat titles, panel titles |
| `--text-2xl` | 30px | Page questions ("What did you do today?") |
| `--text-display` | 32px | Newsreader h1/h2 on the public pages (home sections, log-in, the intro steps), weight 500 |

Headings 22px and up use `--tracking-tight` (−0.02em). Interface line-height is 1.5; writing line-height is 1.65 (`leading-writing`). **Weights: 400 and 600 only; the Newsreader display headings are 500.**

### Logo

**Chosen 20 Nov 2026: black and white.** The "talking o" wordmark (`voxlace` in Outfit Bold, outlined, the o drawn as a speech bubble) and the bubble-o mark, both in **one colour**: ink in light mode and paper in dark mode (`currentColor`, via `components/Logo.tsx`). The teal-o version stays in `design/brand/` for later, but isn't used.

| Where | What |
|---|---|
| Sidebar, phone header, login and guest pages | `<Wordmark />` (20–28px high); the collapsed sidebar shows `<LogoMark />` |
| Browser tab | `public/favicon.svg`: white bubble-o on an ink rounded square |
| iPhone home screen | `public/apple-touch-icon.png`, 180px, full square |
| Link previews (X, LinkedIn, Telegram) | `public/og-image.png`, 1200×630: paper wordmark on ink |
| GitHub app logo | `design/brand/assets/voxlace-logo-ink-512.png` |

Rules: never set "voxlace" in a font; use the component. Keep space around it equal to one o. Don't recolour part of it.

### Space and shape

- 4px grid: `--space-1` to `--space-12` = 4, 8, 12, 16, 24, 32, 48.
- Radius: `--radius-control` 10px (inputs, nav items), `--radius-panel` 16px (cards, panels), `--radius-composer` 28px (the message box), `--radius-bubble` 24px for the user's bubble (and the drawn bubbles on the public pages), **pills for every button**, chips and badges.
- **Borders separate, shadows float.** Cards and panels get a 1px `--line` border. The composer gets the faint `--shadow-composer`; menus, dialogs, tooltips and toasts use `--shadow-float`. Both are layered (owner, 6 Dec 2026, "Calm & crafted"): a hairline, a close contact shadow and a wide faint one, never one dark blur. The explicit dark theme carries every colour the system dark theme does (its greens and reds were missing until 6 Dec 2026). Focused buttons get a 2px neutral `--ink-2` ring; focused fields turn their border `--ink`.
- **Bars never hide focus** (WCAG 2.4.11): pages with a sticky composer or action bar set `scroll-padding-bottom` to the bars' height.
- Layout: a flush sidebar on `--sidebar`, 260px by default and 208–420px by dragging its edge → a 64px icon rail when collapsed → below 768px the ☰ panel, no tab bar. A **right panel** of 300px for notifications and missed posts from 1280px up; below that it's a bell. One centered column, `--column` 720px. The new-chat heading and its composer sit centered, a little under a fifth of the way down (18vh).

### Motion

- `--duration` 150ms for hover and color, `--duration-reveal` 200ms for something appearing (a panel, a draft's text), both with `--ease` `cubic-bezier(0.2, 0, 0, 1)`. Transform and opacity only.
- The one signature moment is the draft text arriving (§10): it fades up once (`.animate-reveal`).
- **Opening, never closing (owner, 6 Dec 2026, "Calm & crafted"):** menus, popovers and tooltips ease in from where they open (`pop-in`: a 0.96 scale and a fade, 150ms); dialogs the same over 200ms with the scrim fading in; sheets slide in from their side (right, left for the phone's ☰, bottom for the phone's weekly plan). Closing is instant, except the right sheet's slide out. Buttons, chips and send actions press in slightly (`active:scale-[0.97]`).
- `prefers-reduced-motion` sets every duration to 0.
- **Touch:** every control is at least 44px on a touch screen (a global rule in `index.css`); 40px with a mouse.

---

## 6. Components

**Recommendation: [shadcn/ui](https://ui.shadcn.com/docs).** It copies accessible component source into your repo (built on headless primitives and Tailwind), so you own and restyle the code instead of fighting a library's look. **Agreed by the product owner, 2 Nov 2026:** used for menus, dialogs and tabs, restyled with the tokens in §5.

**Recipes (21 Nov 2026), `frontend/src/lib/ui.ts`:** `primary` (the one main action), `secondary` (outlined pill), `ghost` (text only), `iconButton` (needs `aria-label` + `Tooltip`), `chip` / `chipOn`, `field`, `panel`. Screens use these instead of writing their own button classes. **Since 14 Dec 2026 (audit P2-2) buttons and chips are components:** `Button` in `components/ui/button.tsx` (variants `primary`, `secondary` (default), `ghost`, `success` for anything that goes out, `danger` for deletes; sizes `md` (default) and `sm`; `asChild` to style a `<Link>`) and `Chip` in `components/ui/chip.tsx` (`on` for toggles, which sets `aria-pressed`; sizes `sm` (default) and `md`). The button and chip recipes in `lib/ui.ts` are derived from them. The same action has one look everywhere: Send now is `success`, Change time is `secondary`. Tooltips and shortcut hints use `components/ui/tooltip.tsx` (`Tooltip`, `Kbd`), never the browser's `title`. The same system in the ui-ux-pro-max layout: `design-system/voxlace/MASTER.md`.

Product components to build on top:

| Component | Job | Must have |
|---|---|---|
| `DraftEditor` | Edit the text | Serif text, selection-scoped revise, autosave indicator |
| `PlatformPreview` | Show the real look | X, LinkedIn (with "see more" fold), Telegram variants |
| `LengthCounter` | Count by platform rule | Uses the shared counting rules and fixture (OPEN_QUESTIONS Q14); amber/red states with text, not color alone |
| `QuickActions` | One-click revisions | Labelled buttons, keyboard reachable, disabled while generating |
| `ReviseBox` | Free-text instruction | Placeholder examples, Enter to send, Shift+Enter for a new line |
| `VersionMenu` | History and restore | Instruction per version, diff view |
| `StatusBadge` | Draft status | Text label + icon, never color alone |
| `AiLabel` | A small "AI draft" tag (FR-11) | Always visible under the draft; never a banner |
| `ActionBar` | Approve / Approve and send / Send now | Button text states the consequence |
| `CalendarItem` | A planned post | Drag + "Move to…" menu, status, platform |
| `EmptyState` | First-use guidance | One sentence + one action |
| `Toast` | Confirm results | Says what happened ("Copied.", "Posted to <channel>.") |
| `CommandBar` | Go anywhere from the keyboard (FR-51) | ⌘/Ctrl+K or the search button; all typed words must match; arrows + Enter; never approves or posts |

---

## 7. States: loading, empty, error

**Colour by meaning (30 Nov 2026, product owner):** green means it goes out or it went well: every **Send now / Retry** is a light green button (`send` in `lib/ui.ts`), Approved, Posted and Scheduled are green pills with a check (`StatusPill`), and confirmations are green with a check (`Confirmed`). Red means an error: every error message is a soft red box with a warning icon (`ErrorNote`), and a missed post's tag stays red. The main button on a screen (Approve, Write drafts) stays near-black, warnings stay neutral, and there's still no amber. Colour never works alone: each has its word and icon.

| Situation | What the user sees |
|---|---|
| Opening the app | The Voxlace mark centred on the page, breathing gently, with three dots under it (still under reduced motion); screen readers hear "Opening Voxlace". `index.html` draws the same mark before the code arrives, so a reload never shows a blank page or a stray "Loading…" in a corner (29 Nov 2026). A wait with a reason says it under the dots ("Saving the drafts you wrote as a guest…"). |
| App can't open | Same centred frame: "Voxlace can't open right now", what happened in plain words, "Your drafts are safe.", **Try again** and **Go home**. Used when `/me` fails and for any page that crashes (the router's error screen). A link that leads nowhere: "This page doesn't exist" with **Go home**. |
| Generating | A placeholder in the draft card's frame appears at once and names the step ("Reading your check-in", "Finding examples to follow", "Writing your X draft", "Checking the length and the facts"), with **Stop**. The API returns the whole draft, so the text then arrives with a short word-by-word reveal (off under reduced motion). Screen readers hear each step once and "Draft ready" when done (`aria-live="polite"`). Stop cancels the wait; if the server finishes anyway, the draft appears. |
| Slow response | After 3 seconds the placeholder adds "Still working…"; after 20 seconds (NFR-3) offer **Cancel** and **Try again**. Never a blank screen. |
| Rate-limited (429) | "The AI is busy right now. Your text is saved. Try again in a minute." with **Try again**. |
| AI unavailable (503) | "Drafts are unavailable right now. Your check-in is saved." with Try again, the free-key offer, and **Copy your check-in** so the user can still post by hand today. |
| Daily limit reached | The limit line in quiet grey (it isn't an error), then "You've used today's free drafts. Add an API key to keep going, or come back tomorrow." with **Add an API key** and **Maybe later** (equal weight). Saving a key writes the failed drafts at once. In a first session, or after Maybe later, one line instead: "Come back tomorrow, or add a free key to keep going today." No "Try again" (it would only fail again). |
| Under 20 posts | Voice strength badge: "Still learning: import more posts for a closer match." (FR-5) |
| Empty chat | Starters by profession under the box. A chat with no drafts: "Your drafts appear here" + platform chips + **Write drafts**. |
| Empty Drafts | "Your drafts will appear here. Start a chat." with a button. |
| Empty Calendar | "Nothing planned this week." (or today) with **Write a post**. |
| Import failed | Names the problem and the fix: "This isn't a Telegram export. Export your channel as JSON from Telegram Desktop." |
| Missed post | The calendar card says "Missed" in `--danger`; it stays in "Needs you" and at the top of Drafts → Approved under "Missed" until it is posted, moved or sent back. |

---

## 8. Writing in the interface

- **One verb per action, everywhere.** Write → Change → Approve → Send now → Posted. The note after an action says what happened: Send now → "Copied." or "Posted to <channel>."
- **Sentence case** for everything. No all-caps labels.
- **One verb per hand-off action (16 Dec 2026):** **Send now** sends an approved post, **Approve and send** approves a draft and sends it in one click, **Change time** moves a planned post (never "Reschedule" or "pick another time"). A missed post says "Send now or change the time."
- **Say what happens.** Most buttons name their consequence. **Exception, 27 Nov 2026 (product owner):** the hand-off button is **Send now** on every screen and every platform, because users read the longer wording ("Copy and open LinkedIn") as copy-and-paste chores. What it does is in the button's tooltip ("Copy and open LinkedIn", "The bot posts it to <channel>"), and the note after it says what happened ("Copied.", "Posted to <channel>.").
- **Errors say what happened and what to do.** No "Oops", no apologies, never "Something went wrong" alone.
- **Talk about the user's world**, not the system: "your posts", "your voice", not "embeddings", "vectors" or "RAG".
- **Times always with a zone hint** when it's ambiguous: "18:00 your time (10:00 New York)".

---

## 9. Accessibility

Target **WCAG 2.2 AA**. The 2.2 additions matter here:

| Criterion | Where it bites in Voxlace |
|---|---|
| 2.5.7 Dragging movements (AA) | Calendar drag must have a click alternative ("Move to…") |
| 2.5.8 Target size, minimum 24×24px (AA) | Quick-action chips, calendar items, icon buttons |
| 2.4.11 Focus not obscured (AA) | The sticky action bar and the bottom composer must not cover the focused element |
| 3.3.8 Accessible authentication (AA) | Login allows password managers and paste; no puzzles |
| 3.3.7 Redundant entry (A) | Don't ask for audience or time zone twice across onboarding and settings |

Also:
- Visible focus on every interactive element: buttons and links get a 2px `--ink-2` ring (neutral grey, never teal: 29 Nov 2026). **Text fields keep their one border and darken it to `--ink` on focus** (28 Nov 2026, product owner: no second ring with a gap); the message box's soft `--line` border turns `--edge`.
- Status is never color alone: add text or an icon (counter, badges, calendar).
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.
- Keyboard: `⌘/Ctrl+K` opens the command bar (go to any place, Profile tab or recent chat; FR-51), `⌘/Ctrl+J` jumps to the page's message box, `⌘/Ctrl+Enter` sends the composer or revise box, `Esc` closes panels. Avoid single-letter shortcuts (WCAG 2.1.4); show shortcuts in tooltips.
- Every form field has a visible label; errors are linked to their field.

---

## 10. Responsive and motion

- **Desktop-first** for writing and planning (1280px). **Mobile must handle the quick jobs:** check a due post, approve, publish, copy. Test at 390px.
- Breakpoints: below 768px the sidebar becomes the ☰ panel and the editor becomes one column with an Edit / Preview switch.
- **Every browser, every phone (owner, 6 Dec 2026):** the same look in the last two versions of Chrome, Safari, Firefox, Samsung Internet and Edge. The page is never wider than the screen: `main` clips sideways overflow (`overflow-x: clip`, so sticky bars still work) and every row that scrolls sideways carries the `scroll-row` class, which positions it (absolute screen-reader text inside can't widen the page), hides its scrollbar and fades the edge that has more (`useScrollFade`). On touch screens typing boxes are at least 16px, so iPhones don't zoom in on tap. Text follows the phone's own text-size setting (rem units, no fixed root size). Writing boxes grow with their text: `field-sizing: content` where the browser has it, a small script (`lib/autoGrow.ts`) in Firefox.
- **Motion only in response to the user,** and one signature moment: the draft text streaming in. No fade-ins on every section, no hover animation on every card.
- **One exception (29 Nov 2026; the thread since 7 Dec 2026):** the homepage's thread draws itself from a check-in to the approved draft once on load (§4.6). Never with reduced motion, never without JavaScript (the prerendered copy is the finished scene until `boot.js` starts it), never on any other page.

---

## 11. Designing with Claude Code

Use **Opus** for design work (`/model opus` in Claude Code): it's the strongest at planning, critique and following a long spec. These steps follow Claude Code's own best practices: plan before you code, and give Claude a check it can run, such as a screenshot compared against the plan.

### The loop for each screen

```mermaid
flowchart LR
    A[Brief<br/>job · primary action · states] --> B[Plan mode<br/>tokens · ASCII wireframe]
    B --> C{You approve?}
    C -->|No| B
    C -->|Yes| D[Build against mocks]
    D --> E[Screenshots<br/>1280 + 390 · light + dark]
    E --> F[design-reviewer subagent<br/>checks this guide + WCAG]
    F -->|Must-fix found| D
    F -->|Clean| G[PR with screenshots]
```

1. **Run `/design-screen <screen>`** (in `.claude/skills/`). It reads this guide and the screen's requirements, writes a brief and an ASCII wireframe, and **stops for your approval**.
2. **Build against mocks** that match `docs/API.md` (`VITE_USE_MOCKS=true`), so design isn't blocked on the backend.
3. **Screenshot and compare.** Claude takes screenshots with Playwright at desktop and mobile widths, in light and dark, and reads them back. A picture of the result is the verification step.
4. **Second opinion.** The `design-reviewer` subagent (`.claude/agents/`) reviews the screenshots against this guide in a fresh context, so the agent that built it isn't grading itself.
5. **PR with before/after screenshots.** The teammate reviews the pictures first, then the code.

### Prompting tips that work

- **Paste a screenshot** of a reference (your sketch, a Figma frame, a competitor screen) and say "match this layout, use our tokens".
- **Name what to avoid** as well as what you want: "no card grid, no gradient, no all-caps labels".
- **Give it real content** from `samples/` instead of lorem ipsum, so line lengths and edge cases are real.
- **One screen per session.** Run `/clear` between screens to keep context lean.
- **Two failed corrections? Start fresh** with a better brief instead of correcting a third time.

### Optional tools (add only if needed)

- Anthropic's `frontend-design` plugin, via `/plugin`, adds general aesthetic guidance. This guide already covers it for Voxlace.
- A Figma MCP server, only if you design in Figma first.

---

## 12. Design QA checklist

Run before every UI pull request (the `design-reviewer` agent uses this list):

- [ ] The primary action is obvious, and its label says what happens
- [ ] Nothing publishes without approval; buttons say what happens (no icon-only primary actions)
- [ ] Nothing about sources, models or scores on drafts; the "AI draft" tag is under the draft in the editor (FR-11)
- [ ] Loading, empty, error and over-limit states designed, not just the happy path
- [ ] Only tokens from §5; no hard-coded colors or one-off font sizes
- [ ] Inter for all text, JetBrains Mono for code; sentence case
- [ ] Contrast passes (4.5:1 text, 3:1 UI); status not shown by color alone
- [ ] Keyboard: every action reachable, focus visible and not covered
- [ ] Targets at least 24×24px; drag has a click alternative
- [ ] Works at 390px and 1280px, light and dark
- [ ] Reduced motion respected
- [ ] Copy follows §8: one verb per action, specific errors, no jargon

---

## 13. Sources

- [Microsoft HAX Toolkit: Guidelines for Human-AI Interaction](https://www.microsoft.com/en-us/haxtoolkit/library/)
- [Nielsen Norman Group: Adding UI Controls to Prompting](https://www.nngroup.com/articles/prompt-controls-genai/)
- [Functional Flexibility in Generative AI Interfaces: text editing with LLMs through conversations, toolbars and prompts (arXiv 2410.10644)](https://arxiv.org/pdf/2410.10644)
- [W3C: What's new in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- [Claude: Improving frontend design through Skills](https://claude.com/resources/articles/improving-frontend-design-through-skills)
- [Claude Code: Best practices](https://code.claude.com/docs/en/best-practices)
- [shadcn/ui documentation](https://ui.shadcn.com/docs)
