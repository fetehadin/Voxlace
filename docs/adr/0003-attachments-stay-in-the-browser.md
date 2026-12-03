# Attachments stay in the user's browser

Supersedes [ADR 0002](0002-pictures-live-on-the-draft-until-posted.md) (3 Dec 2026, product owner).

Users want pictures, video and documents with their posts, and the one VPS has no room to keep other people's video. So an attachment's **file never stays on our server**. It lives in the browser that added it (IndexedDB), next to the draft. The server keeps only what it must know about it (kind, type, size, name and a SHA-256 fingerprint) on the draft row. X and LinkedIn are posted by the user anyway, so the app hands them the file with Copy or Download. For Telegram, "Post to Telegram now" sends the file from the browser through the API to the Bot API in the same request, and nothing is written to disk. A **scheduled** Telegram draft with an attachment can't go out by itself, because at its time the server has no file: it becomes Due like an X draft and the user posts it.

The AI may read an attachment (this reverses ADR 0002's "the AI never sees a picture"). It reads only what is plainly visible or written in it, and never a name, place or number the user didn't give (rule 10). The free AI reads at most one small picture per draft. Bigger files, PDFs and video are read only through the user's own key (FR-48), when that provider can read them.

## Considered options

- **Server disk (ADR 0002):** simple, and the bot can post at any time. But video fills a small disk quickly, it needs a deploy volume and a sweep, and we would hold people's private files. Rejected.
- **Object storage (S3 or similar):** a new paid service (NFR-1). Rejected.
- **Telegram as storage** (upload to a private channel only the bot uses, keep the `file_id`): free, and scheduled sends keep working. But we would still hold the user's files, in a place they can't see or delete, and it only helps Telegram. Rejected for now. It is the way back if scheduled Telegram attachments become a must.
- **Browser only (chosen):** zero bytes on the server, and the files stay private. The costs: an attachment exists only on the device it was added on, clearing the browser's data loses it, and scheduled Telegram drafts with a file become a hand-off.

## Consequences

- The `draft_pictures` table, its endpoints, `PICTURES_DIR` and the Pillow dependency are removed by a new migration. `drafts.attachments` (JSON metadata, no bytes) replaces them.
- The browser re-draws each picture before saving it, which drops hidden data such as GPS location. Video and documents can't be cleaned in the browser, so the app warns instead.
- The app asks the browser to keep its storage (`navigator.storage.persist()`). A file is deleted from the browser when its draft is Posted, discarded or deleted, or 30 days after it was added if it is never posted.
- On another device the draft says "Added on another device": you can still post the text, or add the file again.
- Telegram's caption limit (1,024) still applies to a Telegram draft with an attachment. "Post to Telegram now" sends the files with the text as the caption in one Bot API call, so the exactly-once send (ADR 0001) still holds.
- A prompt log records each attachment the AI read by kind, type, size, name and fingerprint, never the file (rule 9).
