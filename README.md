# Refract — local branch diff viewer

A polished, fully local GitHub-style **Files changed** experience for comparing two git refs in a repository on your machine.

## Quick start

```bash
cd /agent/diff-viewer
npm install
npm run seed          # creates ./sample-repo with branches + commits
npm run dev           # API on :8787, Vite on :5173
```

Open **http://127.0.0.1:5173**. The home screen lists git repositories discovered under `DIFF_VIEWER_ROOT` (dropdown; type to filter). It defaults to the last-opened repo, otherwise the seeded sample repo. Click **Open repo**, then compare `main`…`feature/quick-capture` (pre-selected when that branch is checked out). Use **Rescan** after cloning a new repo.

## Point at another repository

1. On the home screen, pick a repo from the dropdown (search by name or path).
2. Or set env vars before `npm run dev`:

| Variable | Purpose | Default |
|---|---|---|
| `DIFF_VIEWER_ROOT` | Absolute root under which repo paths may resolve (also the scan root) | User home directory |
| `DIFF_VIEWER_REPO` | Preferred default when no last-used repo is stored | `./sample-repo` |
| `PORT` | API port | `8787` |

Paths outside `DIFF_VIEWER_ROOT` are rejected. Discovery walks that jail (bounded depth, skips `node_modules`, `Library`, `.cache`, and other heavy trees). The API never builds a shell string — it always spawns `git` with an argv vector and validates refs/file paths.

## What you get

- Branch list + base/head compare (three-dot `base...head`)
- Compare header: range, file count, +/− totals, latest commit
- File list with status and stats; click to jump
- Expandable per-file unified diffs (split view available)
- Sticky file path headers, language-aware highlighting
- Desktop + mobile layout

## Project layout

| Path | Role |
|---|---|
| `server/index.ts` | Express API |
| `server/git.ts` | Safe `git` invocations + diff parsing |
| `server/pathSecurity.ts` | Root jail + ref/path sanitization |
| `server/discoverRepos.ts` | Bounded git-repo scan under the jail |
| `src/App.tsx` | App shell / compare flow |
| `src/components/*` | Repo picker, header, file list, diff panels |
| `scripts/seed-sample-repo.sh` | Demo repository |
| `sample-repo/` | Generated demo git repo |

## Scripts

- `npm run dev` — API + Vite together
- `npm run seed` — (re)create `sample-repo`
- `npm run build` — production frontend build
