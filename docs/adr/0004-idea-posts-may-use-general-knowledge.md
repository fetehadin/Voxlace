# Idea posts may use the AI's general knowledge

Changes rule 10 (5 Dec 2026, product owner). FR-61.

Until now every draft stated only given facts: the summary card, the day's check-in, approved GitHub items and attachments the AI read. That keeps posts about *what you did* honest, but it leaves nothing to post on a day when you did nothing worth sharing. People in every field post ideas too: a quote, a fact, a resource, a tip, with their own take. So the new-chat screen gets **idea starters**, and an idea post may use the AI's general knowledge.

**Rule 10 now reads:** posts about what you did state only given facts (the summary card, the day's check-in, approved GitHub items, and what is plainly visible or written in an attachment the AI read). Idea posts (Quote, Fact, Resource, Tip and your own starters) may use the AI's general knowledge; you check them before posting. Links the AI writes are opened first, and dead ones are removed.

## What keeps idea posts honest

- **The prompt asks for known, checkable things only.** A quote names its author only when the AI is sure; otherwise it says "a saying". A fact says where it comes from. A link is given only when the AI is sure of the real address.
- **Nothing about the writer.** An idea post says nothing about the writer's own work, results or day, because it wasn't told any.
- **Every link is opened** before the user sees the draft. It is opened only at public addresses, the same check as portfolio pages. A dead link (404, 410, no answer) is removed, and the chat says which one.
- **No source twice.** The AI ends with a `SOURCE:` line. Voxlace removes it from the post and keeps the last 100 sources on the profile, and the prompt lists them as already used.
- **The chat says so.** After the draft: "I wrote your take for you. Edit it so it sounds like you." Then a reminder to check who said the quote, or the source, or the link. The card carries no extra "AI-written" label, because every draft already shows "AI draft".
- **No web search.** The AI answers from what it knows, on the free tier. Grounding with search costs money after a free monthly allowance, and wasn't needed.

## Considered options

- **Keep rule 10 as it was, and have the user paste the quote or fact:** honest, but it's the typing the starters are meant to save. Rejected.
- **Search the web for every idea post (Gemini grounding):** better sources, but a paid service past the free allowance (NFR-1), and slower. Rejected for now.
- **General knowledge, checked by the user (chosen):** free and one tap. The risk is a wrong author or a made-up fact, so the prompt is strict, links are opened, and the chat asks the user to check before posting.

## Consequences

- `ai/prompts/idea.md` is a new template, used only by idea posts. `draft.md`, which writes posts about what you did, doesn't change.
- `profiles` gains `idea_starters`, `custom_starters` and `idea_sources` (migration 0024).
- The made-up-names check (PR 6) skips idea posts, since they are allowed general knowledge.
- Guests get two starters: a life quote and a general fact.
