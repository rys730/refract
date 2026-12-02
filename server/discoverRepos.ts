import fs from 'node:fs'
import path from 'node:path'
import { getAllowedRoot } from './pathSecurity.ts'

export type DiscoveredRepo = {
  path: string
  name: string
}

const MAX_DEPTH = 5
const MAX_REPOS = 400

/** Directory basenames to skip while walking (case-sensitive on disk). */
const SKIP_DIR_NAMES = new Set([
  'node_modules',
  '.cache',
  '.npm',
  '.nvm',
  '.yarn',
  '.pnpm-store',
  '.Trash',
  '.git',
  'Library',
  'Applications',
  'Movies',
  'Music',
  'Pictures',
  'Public',
  'vendor',
  'dist',
  'build',
  '.next',
  'target',
  'coverage',
  'DerivedData',
  '__pycache__',
  '.tox',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  'Carthage',
  'Pods',
])

function isGitRepo(dir: string): boolean {
  try {
    const gitPath = path.join(dir, '.git')
    const st = fs.lstatSync(gitPath)
    return st.isDirectory() || st.isFile()
  } catch {
    return false
  }
}

function shouldSkipDir(name: string): boolean {
  if (SKIP_DIR_NAMES.has(name)) return true
  // Skip most hidden dirs; .git is handled separately via isGitRepo on parent.
  if (name.startsWith('.') && name !== '.') return true
  return false
}

/**
 * Walk allowed root for git repositories. Bounded depth; skips heavy trees.
 * Does not escape the jail root.
 */
export function discoverGitRepos(root = getAllowedRoot()): DiscoveredRepo[] {
  const found: DiscoveredRepo[] = []
  const seen = new Set<string>()

  let realRoot: string
  try {
    realRoot = fs.realpathSync(root)
  } catch {
    return []
  }

  function add(dir: string) {
    if (found.length >= MAX_REPOS) return
    let real: string
    try {
      real = fs.realpathSync(dir)
    } catch {
      return
    }
    const rootWithSep = realRoot.endsWith(path.sep)
      ? realRoot
      : realRoot + path.sep
    if (real !== realRoot && !real.startsWith(rootWithSep)) return
    if (seen.has(real)) return
    seen.add(real)
    found.push({
      path: real,
      name: path.basename(real),
    })
  }

  function walk(dir: string, depth: number) {
    if (found.length >= MAX_REPOS) return
    if (depth > MAX_DEPTH) return

    if (isGitRepo(dir)) {
      add(dir)
    }

    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }

    for (const entry of entries) {
      if (found.length >= MAX_REPOS) return
      if (!entry.isDirectory()) continue
      if (shouldSkipDir(entry.name)) continue
      walk(path.join(dir, entry.name), depth + 1)
    }
  }

  walk(realRoot, 0)

  found.sort((a, b) => {
    const byName = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    if (byName !== 0) return byName
    return a.path.localeCompare(b.path)
  })

  return found
}
