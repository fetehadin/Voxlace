# Learn only from posts you edited

Decided 6 Dec 2026 (product owner). FR-63.

Voxlace writes in your voice by finding your own posts that are close to today's topic and showing them to the AI as examples. Until now every draft you posted through Voxlace joined those examples, including AI text you posted without changing a word.

**Now a posted draft joins your own posts only if you edited it by hand at least once before posting.** It shows in Profile → Your posts labelled "Written in Voxlace", and you can pin or exclude it like an imported post.

## Why

AI text you posted untouched isn't your voice: it's the AI's guess at your voice. If it became an example, the next draft would copy it, and that draft's text would become an example in turn. Over weeks the examples drift from how you write to how the AI writes. A hand edit is the clearest signal that the words are really yours.

## Considered options

- **Learn from every posted draft (before):** the most examples, but the AI ends up copying itself. Rejected.
- **Learn from nothing written in Voxlace:** no drift, but your best recent writing, polished in Voxlace, never helps. Rejected.
- **Learn only from posts you edited by hand (chosen):** a little less to learn from, all of it really yours.
- **Weigh AI-written posts lower instead of leaving them out:** the drift is slower but still there, and harder to explain. Rejected.

## Consequences

- `library._learn_from` checks for an "Edited by hand" version before adding the post. A hand edit's mistake fixes (spelling, grammar, spacing) still count as your edit.
- Migration 0026 changes data only: posts already learned from untouched drafts are **excluded, not deleted** (you can include any of them again in Your posts), and edited, posted drafts that never joined your posts are added and embedded.
- `GET /posts` returns `origin` (`"import"` or `"voxlace"`), so Your posts can say "Written in Voxlace".
