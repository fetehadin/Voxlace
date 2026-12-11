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
| 1 | **You're the author** | Nothing leaves the app without an explicit Approve or Publish click. The button says exactly what happens: "Copy and open Telegram", not "Submit". | G16 (convey consequences), FR-12, NFR-6 |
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

**Left sidebar** (flush with the page's left edge, square corners, a `--line` border on its right, on `--sidebar`; owner, 30 Nov 2026, was a floating rounded card), top to bottom:
- the wordmark, the bell, search and the **theme toggle** (a moon in light mode, a sun in dark: the icon shows where a click takes you), with a line under them;
- **Workspace** (a small heading): **New chat** (an action, so it never shows as the current page); **Chats**, which opens like Drafts to your five most recent chats (6 Dec 2026, product owner), pinned first, then newest first, so a chat you just started shows up at once (no line beside them; a long name fades out before the row's end, never "…"; each row has a ⋯ with the chat's actions, shown on hover, on the open chat and while its menu is open with a mouse, always on a touch screen (owner, 6 Dec 2026); a refresh button shows on hover; **All chats** → `/chats` and **Archived n** sit at its end); **Drafts**, which opens to the **X, LinkedIn and Telegram logos** in a row (the name in a tooltip and for screen readers), each a list of that platform's drafts; and **Calendar**. Both dropdowns remember open or closed per browser. The current page's row is tinted and semibold, never colour alone. A chat's actions are also on its title (6 Dec 2026, product owner): the chat's name sits at the top of the chat, in the top bar on wide screens and in the phone's header, with a ⌄; tapping it opens Rename (edit in place), Regenerate title, Pin/Unpin, Archive and Delete (asks first; approved and scheduled drafts stay) (FR-55);
- at the bottom: **your avatar and name in a rounded pill → Profile**, and the collapse button.

Collapsed, it's a 64px **icon rail**: the logo mark on top, the Workspace icons centred (no chat history), the avatar at the bottom. The collapse button itself is unchanged. **Its width is yours:** drag the sidebar's right edge (or focus it and use ←/→, Shift for bigger steps, Home/End) between 208 and 420px; a double-click resets 260px; dragging far past the minimum collapses it to the rail. Remembered per browser.

**Top bar** (29 Nov 2026, after claude.ai): from 768px up, the content column starts with a fixed 64px bar on `--paper`. Each page puts its **own bold heading and its controls** in it (`<PageBar>`): Calendar with its week arrows and Today/Week, the platform's drafts, Past check-ins (Profile floats instead, §4.4). The heading is said once and lines up with the page's column, and the page starts right under it with no empty band. A chat shows its title there. The bar never draws a line under itself (owner, 30 Nov 2026); sticky parts of a page sit below it, and the page never bounces past its top or bottom. On a phone the heading sits at the top of the page, under the phone's header.

**Notifications** (a post is due now, today's check-in reminder) and **Missed** (approved posts whose time passed without "Posted", each with Post now and Reschedule) open from a **bell** in the sidebar header, or the phone's top bar, at every width. *(Changed 21 Nov 2026: the right sidebar is gone, so the chat canvas keeps its room; the bell shows only when something needs you.)* The bell and its count are neutral (ink, and a `--primary` badge), never amber (30 Nov 2026).

**Notification center (30 Nov 2026, redesigned after the owner's reference the same day):** the bell opens a side panel, 360px from 640px up and full width on a phone, compact (owner, 30 Nov 2026: 12–14px type, nothing bold, small logos and 32px buttons; only the "Notifications" title stays large; touch screens still get 44px buttons), sliding in over 200ms (none with reduced motion); focus goes to the panel, not its first button. Top: a bell and "Notifications"; **All (n)** and **Unread (n)** as a pill switch, and **Mark all as read**. Then, from real data only (`GET /me/notifications` and `GET /drafts`): **Today** (the check-in reminder, Write it); **Needs attention (n)**: posts the bot couldn't send ("Couldn't post", the only red: a faint red card and pill; Retry when the bot can post, otherwise Send now), then missed and due-now posts; **Upcoming (n)**: approved posts in the next 7 days, five then "Show n more"; **Completed (n)**: posted in the last 24 hours. Each card: the platform logo in a circle, "Telegram · Sat 13:11", a status pill (word and icon; neutral except failures, never amber or green), the post's first line in bold, one sentence from real data ("Not marked as posted yet · 2 days late", "Scheduled for tomorrow at 13:06.", "Scheduled for Wed at 16:49.", "The bot couldn't post it: …"), then actions on one row: **Send now**, **Reschedule** and **Open draft →** for posts that need you; **Edit** and **Change time** for upcoming ones; **View draft →** for completed ones. Its ⋯ menu has Mark as read / unread and, for upcoming posts, **Unschedule** (asks first; it stays approved with no time). **Read is remembered in this browser only** (the API has no read state): using a card's action, its menu or Mark all as read marks it read; read never hides anything from All. The bell's number counts unread items that need you; the bell itself stays while anything needs you. Send now and Retry show a turning ring and "Posting…" and can't be pressed twice; the result is said in place ("Copied.", "Posted to …", or the error), and moves are announced to screen readers. At the foot, **Notification settings** opens the reminders in Profile. With nothing: "You're all caught up" ("Nothing unread" on Unread).

**Admin (FR-57, 6 Dec 2026):** admins also get an **Admin** row at the end of Workspace (§4.8). **Send feedback** (FR-64) sits at the bottom of the nav for everyone.

**Credit (owners, 30 Nov 2026):** "Built by Fetehadin.com and nezira.work" (`BuiltBy`, each name linking to its site in a new tab) appears only in the formal places: the homepage footer, the Privacy · Terms line under the log-in, sign-up and guest pages, the foot of the Privacy and Terms pages, and the foot of Profile → Account; the page's `<meta name="author">` names both. Never inside the working screens.

On mobile, Chat · Drafts · Calendar · Profile become a bottom tab bar.

| Place | Purpose | Requirements |
|---|---|---|
| **Chat board** (home, `/` and `/chat/:id`) | "What did you do today?" → Save or Generate → pick platforms → a draft card per platform in the thread → talk to it until it's right → Approve → pick a day → it's on the calendar | FR-6, FR-7, FR-8, FR-10, FR-40, FR-45, FR-46 |
| **Chats** (`/chats`, 30 Nov 2026) | Every chat in one place: search by title (every typed word, any order), **All** and **Archived** tabs, each row with its platforms, "Edited" time and an always-visible ⋯ (ink, not muted, 6 Dec 2026) with the same actions as the chat's title. It lists the 50 most recent chats the API returns and says so at the cap | FR-46, FR-55 |
| **Drafts** (`/drafts/:platform`) | One platform's drafts by status; each card has Reschedule, Discard and, once approved, Copy now; Edit opens its thread | FR-10, FR-11, FR-12 |
| **Calendar** | Your plan: Today and Week; "Your plan this week" (posts a week per platform); "Needs you" for due and missed posts; drag to reschedule; Edit opens the thread | FR-13, FR-35, FR-54 |
| **Homepage** (logged out, `/`) | What Voxlace is, then the guest box as a live demo; see §4.6 | FR-47, FR-50 |
| **Profile** (avatar) | Everything about you, all editable: about you, work and facts, resume and portfolio, timing per platform (International or Local, region chips) and the hours you can post, voice and posts per platform, reminders, Telegram channel name, usage, export and delete | FR-1, FR-5, FR-17, FR-18, FR-20–FR-26, FR-30, FR-33, FR-38, FR-42 |

There's no separate editor page any more: a draft is edited in its thread. `/drafts/:id` opens the thread with that card in focus, so every draft keeps a shareable URL.

---

## 3. Core flows

### First run: from sign-up to first draft in under 5 minutes

Activation is a success metric (SRS §9), so onboarding asks only what the first draft needs. Everything else can wait. *(21 Nov 2026: the flow below is now "write first, optional questions after the draft"; see §4.5.)*

```mermaid
flowchart LR
    A[Invite code + login] --> B[Privacy notice<br/>accept]
    B --> C[Pick platforms<br/>X · LinkedIn · Telegram]
    C --> D[Upload one export<br/>with how-to per platform]
    D --> E[Import result<br/>412 posts · 31 skipped]
    E --> F[Quick questions<br/>role · focus · who reads you]
    F --> G[First draft<br/>from a suggested topic]
    G --> H[Finish profile later<br/>in Profile]
```

- Upload **one** export to start. The others can be added from Voice.
- The export how-to opens beside the upload box: steps, screenshots and "takes about a day" for LinkedIn.
- The first topic is suggested ("Write about what you're building this week") so the user doesn't face a blank box.

### Daily loop

```mermaid
flowchart LR
    A[Chat: what did you do today?] --> B[Generate → pick platforms]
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

**New chat, 30 Nov 2026 (product owner):** the heading is **"Every day has a story."** with "Let's turn yours into something worth sharing." under it; the box's label is "What happened today?" (for screen readers) and its placeholder "Tell Voxlace what happened today…". Picked platforms sit on a tinted circle with the dot (unpicked ones are faded logos). The main button says what Enter writes: "Write a Telegram draft", "Write 2 drafts" ("Write" on phones, with the full name for screen readers), and a turning ring while it saves. A quiet line inside the box names the platforms ("For Telegram and X") and the keys, or says "Pick at least one platform." Options adds **Your X / LinkedIn / Telegram voice**, which opens that platform's voice card in Profile. Under the starters, **Recent drafts**, folded away by default (3 Dec 2026, product owner): closed, one quiet row (chevron, "Recent drafts", the five drafts' logos and counts like "1 draft · 4 approved", All drafts on the right); open, the five you edited last (discarded left out), each with its platform, first line, status in words and edited time, opening its chat. The browser remembers open or closed per list; phones also list recent chats (they have no sidebar), and Past check-ins sits at the end.

**New chat on phones, 6 Dec 2026 (product owner, after research on thumb reach):** minimal. The heading sits in the middle of the screen and the box at the bottom, above the tab bar, where the thumb reaches. The app logos get their own row at the top of the box (logos only, no names); a picked one sits on a soft wash of its own colour with the dot, an unpicked one is grey. The box's placeholder is "What happened today?", and its bottom row has only the mic, the paperclip and the main button: no Options. Above the box, one row of idea buttons you swipe sideways: **GitHub · Thu 19 Nov** first when there's recent work (it fills the box with that day), then Quote, Fact, Resource, Tip; it and the heading step aside once you type. No recent drafts and no profession starter on phones. A chat always writes drafts (owner, 6 Dec 2026): with no app picked, the main button reads **Pick an app** and waits, with "Pick X, LinkedIn or Telegram to write drafts for." under the box (all widths). There is no save-without-drafts anywhere: no Save note, no Options → "Save as a check-in", no `/save`. Past check-ins is no longer in the ☰ menu, Options or under Recent drafts; the page stays at `/checkins`, reached from search. The phone header has **☰** on the left: a panel from the left with New chat, your five latest chats, All chats, Past check-ins and Dark mode / Light mode at the foot; it closes when you go somewhere. In a chat, the header shows the chat's title and its menu instead of the wordmark. Wide screens keep their layout, with the same colour wash on picked logos.

**Changed 21 Nov 2026 (product owner): a canvas, not an endless thread.** (From 6 Dec 2026 the canvas is for screens 1280px and wider only; narrower, the chat is one conversation where each new version appears under the message that asked for it: see "Every change is a new version" below.) The new chat is one question and one box: Enter writes drafts for the platforms picked as chips inside the box (remembered), Shift+Enter is a new line, Options holds each platform's voice, and "/" lists commands (`/x`, `/linkedin`, `/telegram`, `/all`; `/save` and "Save as a check-in" were removed 6 Dec 2026: a chat always writes drafts). Starters under the box follow the user's profession. A chat then shows the check-in, the history (older versions folded, the user's notes) and the message box on the left, and the **draft panel** on the right from 1280px (stacked under the check-in below that): one tab per draft, the newest version open, with one-click changes under the text (Shorter, Punchier, More casual, Add a hook, Translate, Another version, Undo), Preview and Edit as icon buttons, and one primary action (Approve, then the hand-off). "+" writes for a platform the chat doesn't have yet. The wireframe below is the earlier thread, kept for its card contents.

```
┌────────────┐                                                         ┌──────────────┐
│ Voxlace ☾  │   What did you do today?                                │ Notifications│
│ + New chat │   ┌──────────────────────────────────────────────────┐  │ X post due   │
│ Chat       │   │ Finished the Telegram importer, 412 posts in…    │  │  now · Open  │
│  Today's…  │   │                              [Save] [Generate]   │  │              │
│  Importer… │   └──────────────────────────────────────────────────┘  │ Missed       │
│ Drafts ▾   │                                                         │ LinkedIn ·   │
│  X         │   You  Finished the Telegram importer…                  │ Tue 09:00    │
│  LinkedIn  │   ┌ X draft · v1 ─────────────────────── AI draft ┐     │ [Post now]   │
│  Telegram  │   │ Small win today: the Telegram importer works…  │     │ [Reschedule] │
│ Calendar   │   │ 238 / 280   [Approve] [Copy] [Make a LinkedIn…]│     └──────────────┘
│            │   └────────────────────────────────────────────────┘
│ (F) Fete   │   ┌ Replying to: X draft ✕ ─ Tell it what to change… ─ [Send] ┐
└────────────┘   └────────────────────────────────────────────────────────────┘
```

- **Save** keeps the check-in. **Generate** asks "Which platforms?" in the thread (three toggles, remembering the last choice), then posts one card per platform.
- **Cards are the drafts.** A card shows the platform, version, the draft text, the length counter and "AI draft". Click a card to reply to it: the box shows **Replying to: X draft**. With one draft in the thread, replies go to it.
- **Every change is a new version under the message that asked for it (6 Dec 2026, product owner), like ChatGPT's answers.** Below 1280px the chat is one conversation: the check-in, then every message and version in order. Only each draft's newest version is a full, live card (Approve, Post now, the quick changes); older ones fold to one line ("Telegram draft · v2 · Small win today…") with Restore. Your typed change shows at once as your message, with the "Writing…" card under it, and the page scrolls there; the new version takes its place. Quick changes leave their note too ("Shorter", "Another version", "Translate into Amharic"), and so do Restore ("Restored v1"), Undo and a hand edit ("Edited by you"): each adds its new version at the bottom, nothing is reordered or deleted. If you scrolled up to read, a **↓ New version** pill waits above the box instead of moving the page. With two or more drafts, **Replying to: [logo] ▾** above the box says which one the box changes; it follows the draft you last tapped or changed. The chat opens at its newest version. From 1280px the canvas stays: the panel shows the newest version and the chat column keeps one line for it ("X draft · v4 · Edited by you"). A question from the assistant appears as a plain message.
- **The box understands what you meant (6 Dec 2026, product owner).** A change makes a new version; "Make a LinkedIn version" makes that draft (like ⋯ → Make a LinkedIn version, with your words in the chat); a question about the post or Voxlace ("where is the output?", "why these hashtags?") gets a short answer and no new version, on approved and posted posts too; anything else gets one line, "I can only help with this post. Tell me what to change, or ask me about it.", never a made-up answer. On a posted draft the box says "Ask about the posted X draft…".
- **Quick changes** (Shorter, Punchier, More casual, Add a hook) sit above the box when a card is selected. Selecting a sentence in a card scopes the next change to it.
- **Post now (3 Dec 2026, product owner):** beside Approve on a draft, **Post now** approves it with no time and sends it in the same click (X's post box, LinkedIn copy and open, Telegram copy and open, or the bot posts it when connected); the click is the approval (rule 4), then the usual "Did you post it?". The tab opens inside the click so no pop-up blocker stops it.
- **The line under the new-chat box is gone (3 Dec 2026):** the platform logos already say who it's for and the send button's tooltip gives the keys; it only appears to say "Pick at least one platform."
- **Telegram shows Connected by checking (3 Dec 2026):** Telegram only tells the bot "you were made an admin" at that moment, so a bot added before the account was linked never connected. Profile → Connections → Telegram now asks Telegram itself: with the channel's @name (the saved one is checked once when the page opens; **Check connection** checks again), Voxlace confirms the bot is an admin there and the user is too, then shows **Connected to <channel>**. Otherwise it says what's missing ("@VoxlaceBot isn't an admin of FeteScript yet…").
- **Card actions:** Approve; Copy and open (approved cards only: nothing is handed off before Approve, CLAUDE.md rule 4), or, with the Telegram bot connected, **Post to Telegram now**: Approve opens one date-and-time field, with a box above it that also takes a typed time ("wed 2pm", "tomorrow 18:00", "in 2 hours") and repeats it in words before approving (FR-52) ("Approve for this time"; Change time uses the same field, no day chips or reasons), approving says "The bot posts it to <channel> at that time.", the approved card reads "Posts to <channel> Tue 18:00", and a send the bot couldn't make reads "The bot couldn't post it: <reason>" (FR-36, ADR 0001, 24 Nov 2026). Connect it in Profile → Connections → Telegram: Connect Telegram (opens the bot with a one-time link), then "Add @VoxlaceBot to your channel" (Telegram's channel picker with the rights filled in); the page updates by itself, and "Didn't work? Add the bot as an admin by hand" is always shown; ⋯ → Make an X / LinkedIn / Telegram version (a new card, FR-40), Edit by hand, Discard.
- **Fix mistakes after you edit (6 Dec 2026, product owner).** Save edit sends your words through a check that fixes only spelling, grammar, punctuation and spacing: it never rewords, never adds or removes a point, hashtag, @mention or link, never changes a number or the language, and never shortens (the app checks this too and keeps your words if a fix breaks a rule). While it works the button reads "Checking for mistakes…". The one new version reads **"Edited by you · Fixed 2 mistakes"** with **Show changes** (each fix: the old words struck through, the new ones in bold) and **Undo fixes** (your exact words come back in the same version). Nothing to fix: "Edited by you · No mistakes found". At the daily limit your words save as typed with "Couldn't check for mistakes: daily limit reached."; with the AI down, "Couldn't check for mistakes right now. Your words are saved as you wrote them." Profile → Voice & posts → **Your edits** → "Fix mistakes after I edit" (on by default) turns it off for people who break the rules on purpose.
- **Approved posts (6 Dec 2026, product owner; replaces the 28 Nov rule that an edit kept it approved):** Edit by hand still works, but saving it moves the post **back to drafts** ("Saving moves it back to drafts, so you approve the new text."): only text you approved goes out (rule 4). The time is kept: the card says "You changed it after approving. Approve it again to keep Tue 18:00." with **Approve for Tue 18:00** (one tap) and **Pick another time**. Until then the bot doesn't post it and it's off the calendar. Asking the AI for a change to an approved post answers above the box: "It's approved for Tue 18:00. Changing it moves it back to drafts, so you'll approve it again." with **Move to drafts and change it** and **Keep it approved**. AI changes (the quick changes, Translate, Another version) and Undo are drafts-only, so they're hidden on an approved card: they'd make text you haven't approved (rule 4). The top bar has **Copy text** (an icon beside Preview and Edit) on every draft, approved and posted card (drafts too since 29 Nov 2026, product owner: copying the text isn't a hand-off; **Send now**, which copies and opens the platform, still waits for Approve, rule 4), off when the text is over the limit.
- **When writing finishes elsewhere (28 Nov 2026, like Claude):** on another page in Voxlace, a notice at the bottom right says "Your drafts are ready" with **Open** (above the tab bar on a phone); in another tab, the title reads "✓ Drafts ready · Voxlace" until you come back, plus a desktop notification if you allowed it. The writing card's long-wait line says you can leave and offers **Notify me when it's done**, which asks the browser once (browsers only ask after a click).
- **Approve** asks in place: "Which day?" (the next seven days as chips, plus a date). The app answers with the hour it picked and why: "Tue 18:00 · 70% of your audience (Addis Ababa) is off work · Telegram's evening peak" with **Change time**. Then the card shows "Approved · on your calendar".
- **Attachments (FR-58, ADR 0003, 3 Dec 2026, product owner):** a paperclip button in the message box, left of Options, plus dragging a file onto the box or pasting one. Each file shows under the text as a small card (thumbnail or file icon, name, ✕) with an **AI reads this** chip, on by default. Without an own key, only one picture up to 2 MB can be read; otherwise the chip says why ("Add your own key to let the AI read videos", "Your AI can't read PDFs"). On a draft card the files preview as the platform shows them: a picture grid like X's, a video's first frame, or a PDF's first page. Each has Copy (pictures) and Download. On another device: "Added on another device", in the muted colour. A video or PDF shows one quiet line once: "Videos and PDFs can hold your location. Check before posting."
- An empty thread shows starter ideas under the box: one quiet row, the profession's starter, and under it "Write about your GitHub work on Thu 19 Nov" only when there is recent GitHub work (FR-59, 5 Dec 2026).
- **Idea starters (FR-61).** In the same row, after the profession's starter: the user's 4 idea chips (Quote · Fact · Resource · Tip by default) and up to 2 of their own, each with a small sparkle. One tap writes the post for the picked platforms and opens its chat ("Writing your post…" while it works). The chat's first line is the starter; after the draft, a quiet line: "I wrote your take for you. Edit it so it sounds like you." and what to check. Profile → Voice & posts → Idea starters: the 8 built-ins as toggle chips (4 at most; the others wait, disabled), two inputs "Your own starter 1/2", and Save starters. The guest page adds Quote and Fact.
- **Ask instead of guessing (FR-59).** A check-in too thin to write from gets one question in the chat (the nib, then the question), a box "Your answer" whose button says "Write drafts", and a row: "Use GitHub · Thu 19 Nov" for each recent day, then "Write from my profile anyway".
- **Voice input (FR-60).** The new-chat box and "Ask for a change" have a microphone beside the paperclip (tooltip "Speak instead of typing"). Recording, it becomes a pill with a red dot, the time ("0:42") and Stop; at 2:00 it stops by itself. Then "Writing it down…" with a spinner, and the words join the box after anything typed. A note under the text says when to check it ("Transcribed with a backup. Check the Amharic.") or what went wrong. No button where the browser can't record; none for guests.

### 4.2 Drafts

- The sidebar's Drafts opens to X · LinkedIn · Telegram; each opens `/drafts/:platform`.
- Status tabs: Drafts · Approved · Posted · Discarded.
- Each card: first lines, status, scheduled time. Icons along the bottom: **Reschedule** (pick a day; the hour is picked for you), **Copy now** on approved posts only (copies the text and opens X / LinkedIn / your Telegram channel, then asks "Did you post it?" → Posted; a draft shows Approve in its place); with the Telegram bot connected and allowed to post, a Telegram draft shows **Post to Telegram now** instead, here, in the chat, on the calendar and in the bell: the bot sends it and it's Posted, nothing to ask (FR-36, 24 Nov 2026), **Discard** (moves it to Discarded with Undo; the same verb as the chat's ⋯ menu, §8; Discarded has Restore and "Delete forever"). **Edit** opens the thread.

### 4.3 Calendar

**Changed 3 Dec 2026 (FR-54): the weekly plan.** On this week (Today or Week), under the header, "Your plan this week" lists each planned platform as its logo, "2 of 3 posted" and a short bar (semibold when the target is reached), with **Edit plan** at the end. With no plan set there is only a quiet "Plan your week" link. Both open one editor: per platform, a number box you can type into with a − and + beside it (plain grey squares, no outline; owner, 6 Dec 2026). A tap saves at once; a typed number saves on leaving the box or Enter; 0 or empty = no plan; no real top limit (the API stops at 9,999). A small box on wide screens, a sheet from the bottom on a phone, which doesn't open the keyboard by itself. "Saving…" then "Saved" under the rows. Later weeks don't show it.

**Changed 27 Nov 2026 (product owner, after a grilling session): the calendar is your plan, nothing else.** It answers one question: which post goes out on which platform, and when. No best-hours row or shading (the hour is picked on Approve, and timing lives in Profile), no month or day view, no platform filter.

- **Header:** "This week · 23 – 29 Nov" (or "Next week", or the dates), ‹ › and a **Today | Week** switch. Weeks start on Monday and go **forward only**: ‹ is off on this week, and an earlier date in the address opens this week.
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

**Changed 3 Dec 2026 (product owner, FR-16): Timing replaces Audience & timing.** The tab is called **Timing**. Each platform has one card: an International · Local switch that Voxlace sets from the language of the posts ("Voxlace picked this from the language of your posts", or "Let Voxlace choose" once you switched it), a folded "Choose regions" with five chips by clock (International only; none = worldwide) and the best hours this week. Every tap saves; there is no Save button. Below the cards, "Hours you can post" folds away, then the check-in reminders. Who reads you is asked once, as chips in About you (and in the welcome steps), not per platform. No time-zone lists, places, shares, goals or posts per week. Old `?tab=audience` and `?tab=when` links open Timing.

**Changed 29 Nov 2026, later (product owner, like Claude's Settings window): Profile floats.** Opening Profile shows a floating window over the page you were on, with the page dimmed behind it: a title row ("Profile" and your email, a Close button), the sections on the left and the open one on the right, each scrolling on its own. Close, Escape or a click outside goes back to that page. It still has its own address (`/profile?tab=…`), so links and bookmarks open it; opened directly, New chat sits behind it. A phone gets it full screen with a row of pills.

**Changed 29 Nov 2026 (product owner, like Claude's settings): one settings panel.** On a computer, Profile is a single rounded panel the height of the window: a title bar ("Profile" and your email, a line under it), the sections in a compact list on the left (icon + name; About you · Timing · Voice & posts, a divider, Connections · Account; the open one on a `--sunken` fill, no ring), and the open section on the right under its name, each side scrolling on its own. The strength card sits at the top of About you only. On a phone it's the plain page with a row of pills that scrolls sideways (the open one filled `--primary`). Arrow keys move between sections (Radix tabs, vertical on a computer). While a section loads it shows grey placeholder bars in its shape, never the word "Loading…".

**Changed 21 Nov 2026: five tabs, optional things folded.** About you (the basics open: profession, what you're working on, what you're getting better at; the other groups, projects, language and resume fold away and say how many answers are filled) · Audience & timing (with check-in reminders) · Voice & posts · **Connections** (free AI key, Telegram channel, GitHub, which is open only for developers) · Account. Old tab links (`?tab=ai`, `github`, `resume`, `when`) open the new tab at the right section. The list below is the earlier tab set, kept for what each holds.

Tabs: **About you** (role, experience, discipline, your time zone, language), **Work** (projects with name, one line and link; stack; focus areas; facts the AI may use), **Resume & portfolio** (upload a PDF/DOCX, enter a URL, review the cleaned text before it's used), **Audience** (per platform: profession, places with shares on a time-zone search, goal, posts per week, and a preview of the best hours), **When you post** (posting window, days off, reminders), **Voice & posts** (per platform: voice card, stats, pin/exclude, import, Telegram channel name), **Account** (usage, export, delete).

### 4.5 First run

**Changed 21 Nov 2026 (product owner): one question, then a draft.** After sign-up (and the invite and privacy steps), a new account lands on "What did you do today?" with "One line is enough. You'll get a draft to edit in seconds." Editing beats a blank page, so nothing is asked first. Under the first drafts, an optional card asks two one-tap questions (what you do, why you post) and offers "Import your past posts"; "Not now" hides it for a week, and accounts that already have a role never see it. The old four-step setup still opens at `/welcome` but nothing sends anyone there. Everything else waits in Profile.

### 4.6 Homepage (logged out)

**Redesigned 29 Nov 2026 by the product owner (after three prototypes; the product tour won, with the bento's two-column FAQ).** A logged-out visitor at `/` gets a minimal product tour led by the motto. It answers, in order: what Voxlace does, how, where posts go, what it never does, questions. There is no writing box here: every call to action is **Try it free** (the guest box at `/try`) or **Create an account** (sign-up).

```
┌──────────────────────────────────────────────────────────────┐
│ voxlace   How it works  Questions          Log in [Try it free]│ sticky, paper, hairline
├──────────────────── dark (the app's own dark theme) ─────────┤
│ Drafts in your voice.                                          │ the motto, 2 lines,
│ You approve every post.            (line 2 in --ink-2)         │ clamp 2.6–5rem, 600
│ Voxlace learns how you write…      [Try it free] [Create an…]  │
│ ┌ app window: sidebar │ check-in bubble ───────────────────┐   │ the one moving moment
│ │                     │ [X draft] [LinkedIn] [Telegram]    │   │ (§10)
│ │                     │ X: (Approved for Tue 09:00)        │   │
├─┴─────────────────────┴────────────────────────────────────┴───┤
│ How it works     Step 1 · Step 2 · Step 3 (a real sequence)    │ 2px ink rule over each
│ Where your posts go   one row per platform: logo, name, what   │ hairline rows
│ Voxlace never   four promises, an amber dot each, 2 columns    │
│ Questions   12, two columns of <details>, then a contact line  │
├──────────────────── dark ────────────────────────────────────┤
│ What did you do today?   [Try it free] [Create an account]     │
├──────────────────────────────────────────────────────────────┤
│ footer: wordmark, the motto, Privacy, Terms, Contact           │
└──────────────────────────────────────────────────────────────┘
```

- **One bold thing:** the app window in the hero. Everything else is quiet: Inter 400 and 600 only, the app's tokens, left-aligned, hairline dividers, no gradients, glows or card grids. The two dark bands are the app's own dark theme (`data-theme="dark"`), so the window looks like the real app in both themes.
- **The window replays once** (§10): the check-in types in, the three drafts write themselves paragraph by paragraph, then the X draft is approved for a time (a `--thread` pill). It is decorative (`aria-hidden`); its `<figcaption>` says what it shows. The drafts are written for the page, never a user's posts.
- **Honest by rule:** every sentence must match what the app does today, and changes in the same PR as the behaviour (`pages/Home/homeContent.ts`). No testimonials until there's real beta feedback; Amharic is named only once FR-56's test is done.
- **Prerendered:** the build writes the still, finished scene into `dist/index.html` (Google's branding check and search engines read it without JavaScript); `index.html` clears it for logged-in visitors and other pages.
- The header is sticky; `scroll-padding-top` keeps a focused control clear of it (WCAG 2.4.11).

**Try it free (`/try`, FR-47).** The guest box on its own page: a small header (the wordmark back home, Log in, Create an account), "Try Voxlace", the role chips, the box, starters, the quiet "No account needed" line and the drafts.

- **Role chips** change the starter chips and the example draft only; they don't save anything. The example card says "Example" and disappears once the visitor has a real draft.
- The box is the same `Composer` as the app (pill, platform chips inside, round send button).
- Under the box, one quiet line: no account needed, nothing saved, and guest drafts use a general style until you import your posts.
- Writing shows the app's writing card per platform with **Stop** (§7); a guest's late answer after Stop is dropped, because nothing is saved.
- Logged in, `/try` opens the app.

### 4.8 Admin (`/admin`, FR-57)

**Added 6 Dec 2026 (product owner, after Hidl's admin panel):** the same layout as Hidl's, in Voxlace's own colours. Only admins see it; for anyone else `/admin` is a page that doesn't exist, and the API answers 404.

- **Where:** an **Admin** row with a shield icon at the end of the sidebar's Workspace list, and in the phone menu, for admins only. The top bar says "Admin" with the role in a small outlined pill on the right ("Admin" or "Super admin").
- **Tabs** under the bar, as a row of links in a thin bordered box (the current one tinted and semibold): **Overview · Users · Feedback · AI · Audit log · System**. New feedback shows as a red count on the Feedback tab and, on the Overview, a bordered banner "n new pieces of feedback waiting · Open the inbox →". PostHog analytics comes later.
- **Users:** a round search field ("Search by email"), "n accounts", then a table: email (a link, with an outlined **Admin** / **Super admin** badge and a soft red **Suspended** one), joined, last active (UTC), drafts, posted. **One person** (`/admin/users/:id`, "‹ All users" above): a panel of counts (chats, check-ins, their own posts, drafts · posted, this week, days active, AI calls, Telegram, GitHub) ending "Counts only. Admins never see what anyone wrote.", and beside it, **for super admins only**, three rows: **Admin access** (Make admin / Make super admin / Make regular admin / Remove admin, each asking first and saying what the role can do), **Suspend…** (a dialog with chips 1 day · 7 days · 30 days · Until I lift it, then a red Suspend; once suspended the row says until when and offers **Lift suspension**), and **Delete account** in red (asks first; says they could sign up again, so suspend to keep someone out). An admin can't be suspended or deleted (buttons disabled with "Remove their admin access first…"); your own account has no actions. A regular admin sees the counts and "Only a super admin can…".
- **Feedback inbox:** chips New · In progress · Resolved · Archived · All (New first). Each item is a bordered card: a kind pill (Bug in soft red, the others outlined), the sender's email (a link to their page), when, the page in mono, the message, then a Reply box ("they see it in Send feedback"), a status select and **Send reply** (on a new item a reply also marks it Resolved). Empty: "Nothing new. You're all caught up."
- **Send feedback (every user, FR-64):** a megaphone row pinned to the bottom of the sidebar's nav (and in the phone menu) with a dot when the team has replied. It opens a dialog: chips Bug · Idea · Praise · Other, a message box, Cancel and Send; sent, it says "Sent. Thank you, it's with the team." Under it, "Your feedback": each earlier message with its date and status in words, and the team's reply in a bubble. Opening it marks replies read.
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
| `--sidebar` | `#F8F8F7` | `#201F1D` | Sidebar and mobile tab bar |
| `--bubble` | `#F4F3F1` | `#2B2926` | The user's message bubble |
| `--composer` | `#FFFFFF` | `#1F1E1C` | The message box |
| `--sunken` | `#EDECE9` | `#2B2926` | Hover and current nav item, chips, status badges |
| `--line` | `#EAE9E6` | `#302E2B` | Dividers and card borders (decorative) |
| `--edge` | `#878580` | `#8E8A84` | Outlines of inputs and buttons (≥ 3:1) |
| `--ink` | `#171717` | `#EDEBE7` | Main text |
| `--ink-2` | `#5E5C58` | `#A9A59F` | Secondary text, meta lines, placeholders |
| `--primary` | `#171717` | `#F5F3EF` | **Primary buttons**, the send button, selected chips |
| `--on-primary` | `#FFFFFF` | `#171717` | Text on primary buttons |
| `--thread` | `#2B6B5B` | `#72C4AE` | The AI mark only: "AI draft" label, links (never a border or focus ring) |
| `--signal` | `#171717` | `#EDEBE7` | Near the limit, "still learning", due now. **The text colour, never amber or orange** (owner, 30 Nov 2026): the icon and the words carry the warning, as they always had to (WCAG 1.4.1) |
| `--danger` | `#B42318` | `#F87171` | Over the limit, errors, missed, delete |
| `--danger-soft` | `#FEE4E2` | `#3A1D1B` | The background of an error box (`ErrorNote`) and a failure pill |
| `--success` | `#166534` | `#86EFAC` | **Things that go out or went well** (30 Nov 2026): Send now's text, Approved / Posted / Scheduled pills, confirmations ("Copied.", "Saved.") |
| `--success-soft` | `#DCFCE7` | `#163B25` | The light green fill of Send buttons and success pills (`--success-soft-hover` one step darker on hover) |
| `--color-linkedin` | `#0A66C2` | `#0A66C2` | LinkedIn's own blue: its logo and its calendar cards' edge |
| `--color-telegram` | `#26A5E4` | `#26A5E4` | Telegram's own blue: its logo and its calendar cards' edge |

**Platform logos (27 Nov 2026):** X, LinkedIn and Telegram are shown with their own published logos in their own colours (`PlatformMark`), never redrawn line icons: X's mark follows the text colour (it has no colour of its own), LinkedIn is the blue "in" square, Telegram the blue circle with the white plane. **The logo is the name (changed 27 Nov 2026 by the product owner):** wherever a platform is labelled (the composer's platform picker, the sidebar's Drafts, draft tabs and cards, the calendar), the logo stands alone, with no chip background and no visible name. The name stays in a tooltip and for screen readers (`aria-label` or `sr-only`). In the composer, a picked platform is in full colour with a dot under it; an unpicked one is grey and faded, so "picked" never rests on colour alone. Sentences still name the platform ("Make a LinkedIn version", "Write a Telegram draft", page headings).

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

### Type

| Role | Typeface | Fallback for Amharic (FR-24) | Notes |
|---|---|---|---|
| Everything: interface and the user's writing | **Inter** 400/600 (chosen 20 Nov 2026) | **Noto Sans Ethiopic** | One family, like ChatGPT. Sentence case. |
| Code, keys, repo names | **JetBrains Mono** 400 | — | `font-mono`, and every `code` / `pre` / `kbd` by default |
| Platform previews | The platform's own system stack (+ Noto Sans Ethiopic) | same | So the preview looks like the real post |
| Numbers in counters | Inter with `tabular-nums` | — | Digits don't jump while typing |

Inter has no Ethiopic letters, so the browser takes each Amharic character from Noto Sans Ethiopic, named right after it. All three fonts are OFL-licensed and **self-hosted** through `@fontsource` packages, so user pages make no third-party font requests.

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 13px | Meta lines, badges, hints, sidebar section titles |
| `--text-sm` | 14px | Buttons, navigation, labels |
| `--text-md` | 16px | Interface body **and the user's writing** (messages, drafts, check-ins), line-height 1.65 |
| `--text-lg` | 18px | Sidebar wordmark |
| `--text-xl` | 22px | Chat titles, panel titles |
| `--text-2xl` | 30px | Page questions ("What did you do today?") |

Headings 22px and up use `--tracking-tight` (−0.02em). Interface line-height is 1.5; writing line-height is 1.65 (`leading-writing`). **Weights: 400 and 600 only.**

### Logo

**Chosen 20 Nov 2026: black and white.** The "talking o" wordmark (`voxlace` in Outfit Bold, outlined, the o drawn as a speech bubble) and the bubble-o mark, both in **one colour**: ink in light mode and paper in dark mode (`currentColor`, via `components/Logo.tsx`). The teal-o version stays in `design/brand/` for later, but isn't used.

| Where | What |
|---|---|
| Sidebar, phone header, login, guest and status pages | `<Wordmark />` (20–28px high); the collapsed sidebar shows `<LogoMark />` |
| Browser tab | `public/favicon.svg`: white bubble-o on an ink rounded square |
| iPhone home screen | `public/apple-touch-icon.png`, 180px, full square |
| Link previews (X, LinkedIn, Telegram) | `public/og-image.png`, 1200×630: paper wordmark on ink |
| GitHub app logo | `design/brand/assets/voxlace-logo-ink-512.png` |

Rules: never set "voxlace" in a font; use the component. Keep space around it equal to one o. Don't recolour part of it.

### Space and shape

- 4px grid: `--space-1` to `--space-12` = 4, 8, 12, 16, 24, 32, 48.
- Radius: `--radius-control` 10px (inputs, nav items), `--radius-panel` 16px (cards, panels), `--radius-composer` 28px (the message box), `rounded-3xl` for the user's bubble, **pills for every button**, chips and badges.
- **Borders separate, shadows float.** Cards and panels get a 1px `--line` border. The composer gets the faint `--shadow-composer`; menus, dialogs, tooltips and toasts use `--shadow-float`. Both are layered (owner, 6 Dec 2026, "Calm & crafted"): a hairline, a close contact shadow and a wide faint one, never one dark blur. The explicit dark theme carries every colour the system dark theme does (its greens and reds were missing until 6 Dec 2026). Focused buttons get a 2px neutral `--ink-2` ring; focused fields turn their border `--ink`.
- **Bars never hide focus** (WCAG 2.4.11): pages with a sticky composer or action bar set `scroll-padding-bottom` to the bars' height.
- Layout: a flush sidebar on `--sidebar`, 260px by default and 208–420px by dragging its edge → a 64px icon rail when collapsed → bottom tab bar below 768px. A **right panel** of 300px for notifications and missed posts from 1280px up; below that it's a bell. One centered column, `--column` 720px. The new-chat heading and its composer sit centered, a little under a fifth of the way down (18vh).

### Motion

- `--duration` 150ms for hover and color, `--duration-reveal` 200ms for something appearing (a panel, a draft's text), both with `--ease` `cubic-bezier(0.2, 0, 0, 1)`. Transform and opacity only.
- The one signature moment is the draft text arriving (§10): it fades up once (`.animate-reveal`).
- **Opening, never closing (owner, 6 Dec 2026, "Calm & crafted"):** menus, popovers and tooltips ease in from where they open (`pop-in`: a 0.96 scale and a fade, 150ms); dialogs the same over 200ms with the scrim fading in; sheets slide in from their side (right, left for the phone's ☰, bottom for the phone's weekly plan). Closing is instant, except the right sheet's slide out. Buttons, chips and send actions press in slightly (`active:scale-[0.97]`).
- `prefers-reduced-motion` sets every duration to 0.
- **Touch:** every control is at least 44px on a touch screen (a global rule in `index.css`); 40px with a mouse.

---

## 6. Components

**Recommendation: [shadcn/ui](https://ui.shadcn.com/docs).** It copies accessible component source into your repo (built on headless primitives and Tailwind), so you own and restyle the code instead of fighting a library's look. **Agreed by the product owner, 2 Nov 2026:** used for menus, dialogs and tabs, restyled with the tokens in §5.

**Recipes (21 Nov 2026), `frontend/src/lib/ui.ts`:** `primary` (the one main action), `secondary` (outlined pill), `ghost` (text only), `iconButton` (needs `aria-label` + `Tooltip`), `chip` / `chipOn`, `field`, `panel`. Screens use these instead of writing their own button classes. Tooltips and shortcut hints use `components/ui/tooltip.tsx` (`Tooltip`, `Kbd`), never the browser's `title`. The same system in the ui-ux-pro-max layout: `design-system/voxlace/MASTER.md`.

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
| `ActionBar` | Approve / Publish / Open in X | Button text states the consequence |
| `CalendarItem` | A planned post | Drag + "Move to…" menu, status, platform |
| `EmptyState` | First-use guidance | One sentence + one action |
| `Toast` | Confirm results | Same verb as the action ("Published to Telegram") |
| `CommandBar` | Go anywhere from the keyboard (FR-51) | ⌘/Ctrl+K or the search button; all typed words must match; arrows + Enter; never approves or posts |

---

## 7. States: loading, empty, error

**Colour by meaning (30 Nov 2026, product owner):** green means it goes out or it went well: every **Send now / Post to Telegram now / Retry** is a light green button (`send` in `lib/ui.ts`), Approved, Posted and Scheduled are green pills with a check (`StatusPill`), and confirmations are green with a check (`Confirmed`). Red means an error: every error message is a soft red box with a warning icon (`ErrorNote`), and a missed post's tag stays red. The main button on a screen (Approve, Write drafts) stays near-black, warnings stay neutral, and there's still no amber. Colour never works alone: each has its word and icon.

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

- **One verb per action, everywhere.** Generate → Revise → Approve → Schedule → Publish. The toast repeats the verb: Publish → "Published".
- **Sentence case** for everything. No all-caps labels.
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
- Breakpoints: below 768px the sidebar becomes a bottom bar and the editor becomes one column with an Edit / Preview switch.
- **Every browser, every phone (owner, 6 Dec 2026):** the same look in the last two versions of Chrome, Safari, Firefox, Samsung Internet and Edge. The page is never wider than the screen: `main` clips sideways overflow (`overflow-x: clip`, so sticky bars still work) and every row that scrolls sideways carries the `scroll-row` class, which positions it (absolute screen-reader text inside can't widen the page), hides its scrollbar and fades the edge that has more (`useScrollFade`). On touch screens typing boxes are at least 16px, so iPhones don't zoom in on tap. Text follows the phone's own text-size setting (rem units, no fixed root size). Writing boxes grow with their text: `field-sizing: content` where the browser has it, a small script (`lib/autoGrow.ts`) in Firefox.
- **Motion only in response to the user,** and one signature moment: the draft text streaming in. No fade-ins on every section, no hover animation on every card.
- **One exception (29 Nov 2026):** the homepage's app window replays that same moment once on load (§4.6). Never with reduced motion, never on any other page.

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
