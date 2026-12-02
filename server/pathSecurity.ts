import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Absolute directory under which repo paths may be resolved (and scanned). */
export function getAllowedRoot(): string {
  const raw = process.env.DIFF_VIEWER_ROOT?.trim()
  if (raw) return path.resolve(raw)
  return path.resolve(os.homedir())
}

/**
 * Resolve a user-supplied repo path safely under the allowed root.
 * Rejects traversal, non-directories, and paths that are not git repos.
 */
export function resolveRepoPath(input: string): {
  ok: true
  repoPath: string
} | { ok: false; error: string } {
  if (!input || typeof input !== 'string') {
    return { ok: false, error: 'Repository path is required' }
  }

  const trimmed = input.trim()
  if (trimmed.length === 0 || trimmed.length > 4096) {
    return { ok: false, error: 'Invalid repository path' }
  }

  // Disallow null bytes and obvious shell metacharacters in the path itself
  if (/[\0\n\r]/.test(trimmed)) {
    return { ok: false, error: 'Invalid characters in path' }
  }

  const root = getAllowedRoot()
  const resolved = path.resolve(root, path.isAbsolute(trimmed) ? trimmed : trimmed)

  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep
  if (resolved !== root && !resolved.startsWith(rootWithSep)) {
    return {
      ok: false,
      error: `Path must be under allowed root: ${root}`,
    }
  }

  let real: string
  try {
    real = fs.realpathSync(resolved)
  } catch {
    return { ok: false, error: 'Path does not exist' }
  }

  const realRoot = fs.realpathSync(root)
  const realRootWithSep = realRoot.endsWith(path.sep)
    ? realRoot
    : realRoot + path.sep
  if (real !== realRoot && !real.startsWith(realRootWithSep)) {
    return {
      ok: false,
      error: `Path must be under allowed root: ${root}`,
    }
  }

  let stat: fs.Stats
  try {
    stat = fs.statSync(real)
  } catch {
    return { ok: false, error: 'Path is not accessible' }
  }

  if (!stat.isDirectory()) {
    return { ok: false, error: 'Path is not a directory' }
  }

  const gitDir = path.join(real, '.git')
  if (!fs.existsSync(gitDir)) {
    return { ok: false, error: 'Not a git repository (missing .git)' }
  }

  return { ok: true, repoPath: real }
}

/** Git refs: branches, tags, SHAs — no option flags or metacharacters. */
const REF_RE = /^(?:[0-9a-f]{4,40}|[A-Za-z0-9][A-Za-z0-9._/\-]*)$/

export function assertSafeRef(ref: string, label = 'ref'): string {
  const value = ref?.trim()
  if (!value || value.length > 256) {
    throw new Error(`Invalid ${label}`)
  }
  if (value.startsWith('-')) {
    throw new Error(`${label} must not start with '-'` )
  }
  if (!REF_RE.test(value)) {
    throw new Error(`Invalid ${label}: only letters, numbers, ., _, -, / allowed`)
  }
  return value
}

/** Repo-relative file path for `git show` / pathspecs — no absolute or traversal. */
export function assertSafeRepoFile(filePath: string): string {
  const value = filePath?.trim()
  if (!value || value.length > 4096) {
    throw new Error('Invalid file path')
  }
  if (value.startsWith('/') || value.includes('\0') || value.includes('\\')) {
    throw new Error('Invalid file path')
  }
  const normalized = path.posix.normalize(value.replace(/\\/g, '/'))
  if (normalized.startsWith('../') || normalized === '..' || normalized.startsWith('/')) {
    throw new Error('File path traversal is not allowed')
  }
  return normalized
}
