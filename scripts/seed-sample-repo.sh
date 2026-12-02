#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$ROOT/sample-repo"

rm -rf "$REPO"
mkdir -p "$REPO"
cd "$REPO"

git init -b main
git config user.name "Refract Demo"
git config user.email "demo@refract.local"

mkdir -p src styles

cat > README.md <<'EOF'
# Aurora Notes

A tiny sample app used to demonstrate Refract diffs.
EOF

cat > src/app.ts <<'EOF'
export type Note = {
  id: string
  title: string
  body: string
}

export function createNote(title: string, body: string): Note {
  return {
    id: crypto.randomUUID(),
    title,
    body,
  }
}

export function listTitles(notes: Note[]): string[] {
  return notes.map((n) => n.title)
}
EOF

cat > src/format.ts <<'EOF'
export function truncate(text: string, max = 80): string {
  if (text.length <= max) return text
  return text.slice(0, max - 1) + '…'
}
EOF

cat > styles/main.css <<'EOF'
:root {
  --ink: #1b2430;
  --paper: #f7f3ea;
}

body {
  margin: 0;
  font-family: Georgia, serif;
  color: var(--ink);
  background: var(--paper);
}
EOF

git add .
git commit -m "Initial aurora notes skeleton"

# feature branch with substantive edits
git checkout -b feature/quick-capture

cat > src/app.ts <<'EOF'
export type Note = {
  id: string
  title: string
  body: string
  pinned?: boolean
  createdAt: string
}

export function createNote(title: string, body: string): Note {
  return {
    id: crypto.randomUUID(),
    title: title.trim() || 'Untitled',
    body,
    pinned: false,
    createdAt: new Date().toISOString(),
  }
}

export function listTitles(notes: Note[]): string[] {
  return [...notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    .map((n) => n.title)
}

export function pinNote(note: Note): Note {
  return { ...note, pinned: true }
}
EOF

cat > src/search.ts <<'EOF'
import type { Note } from './app'

export function searchNotes(notes: Note[], query: string): Note[] {
  const q = query.trim().toLowerCase()
  if (!q) return notes
  return notes.filter(
    (n) =>
      n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q),
  )
}
EOF

cat > styles/main.css <<'EOF'
:root {
  --ink: #14212b;
  --paper: #eef3f6;
  --accent: #0b6e6b;
}

body {
  margin: 0;
  font-family: "Manrope", sans-serif;
  color: var(--ink);
  background: var(--paper);
}

.note-card {
  border-left: 3px solid var(--accent);
  padding: 0.75rem 1rem;
}
EOF

cat >> README.md <<'EOF'

## Quick capture

The `feature/quick-capture` branch adds pinning and search.
EOF

git add .
git commit -m "Add pinning, search, and refreshed styles"

# delete format on feature for a deleted-file diff
git rm src/format.ts
git commit -m "Remove unused truncate helper"

# second branch for another compare angle
git checkout main
git checkout -b chore/docs-polish
cat > CONTRIBUTING.md <<'EOF'
# Contributing

Keep commits focused. Prefer small pull requests.
EOF
git add CONTRIBUTING.md
git commit -m "Add contributing guide"

git checkout feature/quick-capture

echo "Sample repo ready at $REPO"
git log --oneline --decorate --graph --all | head -20
