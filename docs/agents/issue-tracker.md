# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/NNNNN-<feature-slug>/`, where `NNNNN` is a zero-padded 5-digit sequence number (`00001`, `00002`, …)
- To start a new feature, find the highest `NNNNN` prefix already in `.scratch/` and use the next number (start at `00001` if none exist)
- The spec is `.scratch/NNNNN-<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/NNNNN-<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file (see `triage-labels.md` for the role strings)
- Comments and conversation history append to the bottom of the file under a `## Comments` heading

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/NNNNN-<feature-slug>/` (creating the directory with the next sequence number if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/NNNNN-<effort>/map.md` (the Notes / Decisions-so-far / Fog body), numbered the same way as feature directories.
- **Child ticket**: `.scratch/NNNNN-<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/NNNNN-<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then add a context pointer (gist + link) under the `## Decisions so far` heading in `map.md`.
