import { spawn } from 'node:child_process'
import { assertSafeRef, assertSafeRepoFile } from './pathSecurity.ts'

const GIT_TIMEOUT_MS = 30_000
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024

export type GitResult = {
  stdout: string
  stderr: string
  code: number
}

/**
 * Run git with an explicit argv vector (never a shell string).
 */
export function runGit(
  repoPath: string,
  args: string[],
  options: { timeoutMs?: number } = {},
): Promise<GitResult> {
  const timeoutMs = options.timeoutMs ?? GIT_TIMEOUT_MS

  return new Promise((resolve, reject) => {
    const child = spawn('git', ['-C', repoPath, ...args], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        GIT_OPTIONAL_LOCKS: '0',
        LC_ALL: 'C',
      },
    })

    const chunks: Buffer[] = []
    const errChunks: Buffer[] = []
    let total = 0
    let killed = false

    const timer = setTimeout(() => {
      killed = true
      child.kill('SIGKILL')
    }, timeoutMs)

    child.stdout.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > MAX_OUTPUT_BYTES) {
        killed = true
        child.kill('SIGKILL')
        return
      }
      chunks.push(chunk)
    })

    child.stderr.on('data', (chunk: Buffer) => {
      errChunks.push(chunk)
    })

    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      if (killed && total > MAX_OUTPUT_BYTES) {
        reject(new Error('Git output exceeded size limit'))
        return
      }
      if (killed) {
        reject(new Error('Git command timed out'))
        return
      }
      resolve({
        stdout: Buffer.concat(chunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8'),
        code: code ?? 1,
      })
    })
  })
}

export type BranchInfo = {
  name: string
  current: boolean
  isDefault: boolean
}

export async function listBranches(repoPath: string): Promise<{
  branches: BranchInfo[]
  head: string
  defaultBranch: string
}> {
  const [branchResult, headResult, symbolic] = await Promise.all([
    runGit(repoPath, ['branch', '--format=%(refname:short)%09%(HEAD)']),
    runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD']),
    runGit(repoPath, [
      'symbolic-ref',
      'refs/remotes/origin/HEAD',
    ]).catch(() => ({ stdout: '', stderr: '', code: 1 })),
  ])

  if (branchResult.code !== 0) {
    throw new Error(branchResult.stderr || 'Failed to list branches')
  }

  const head = headResult.stdout.trim() || 'HEAD'
  let defaultBranch = 'main'
  const originHead = symbolic.stdout.trim()
  if (originHead.startsWith('refs/remotes/origin/')) {
    defaultBranch = originHead.replace('refs/remotes/origin/', '')
  }

  const names = branchResult.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, marker] = line.split('\t')
      return { name: name.trim(), current: marker === '*' }
    })

  const localNames = new Set(names.map((b) => b.name))
  if (!localNames.has(defaultBranch)) {
    if (localNames.has('main')) defaultBranch = 'main'
    else if (localNames.has('master')) defaultBranch = 'master'
    else if (names.length > 0) {
      const nonCurrent = names.find((b) => !b.current)
      defaultBranch = nonCurrent?.name ?? names[0].name
    }
  }

  const branches: BranchInfo[] = names.map((b) => ({
    ...b,
    isDefault: b.name === defaultBranch,
  }))

  return { branches, head, defaultBranch }
}

export type FileChange = {
  path: string
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied' | 'typechange' | 'unknown'
  additions: number
  deletions: number
  oldPath?: string
}

export type CompareSummary = {
  base: string
  head: string
  baseSha: string
  headSha: string
  mergeBase: string
  ahead: number
  behind: number
  files: FileChange[]
  additions: number
  deletions: number
  fileCount: number
  commits: Array<{
    sha: string
    shortSha: string
    subject: string
    author: string
    date: string
  }>
}

function mapStatus(code: string): FileChange['status'] {
  switch (code[0]) {
    case 'A':
      return 'added'
    case 'M':
      return 'modified'
    case 'D':
      return 'deleted'
    case 'R':
      return 'renamed'
    case 'C':
      return 'copied'
    case 'T':
      return 'typechange'
    default:
      return 'unknown'
  }
}

export async function compareRefs(
  repoPath: string,
  baseRaw: string,
  headRaw: string,
): Promise<CompareSummary> {
  const base = assertSafeRef(baseRaw, 'base')
  const head = assertSafeRef(headRaw, 'head')

  const [baseShaR, headShaR, mergeBaseR] = await Promise.all([
    runGit(repoPath, ['rev-parse', base]),
    runGit(repoPath, ['rev-parse', head]),
    runGit(repoPath, ['merge-base', base, head]),
  ])

  if (baseShaR.code !== 0) throw new Error(`Unknown base ref: ${base}`)
  if (headShaR.code !== 0) throw new Error(`Unknown head ref: ${head}`)
  if (mergeBaseR.code !== 0) {
    throw new Error('No common ancestor between base and head')
  }

  const baseSha = baseShaR.stdout.trim()
  const headSha = headShaR.stdout.trim()
  const mergeBase = mergeBaseR.stdout.trim()

  const [numstatR, nameStatusR, aheadBehindR, logR] = await Promise.all([
    runGit(repoPath, ['diff', '--numstat', `${base}...${head}`]),
    runGit(repoPath, ['diff', '--name-status', '-M', `${base}...${head}`]),
    runGit(repoPath, [
      'rev-list',
      '--left-right',
      '--count',
      `${base}...${head}`,
    ]),
    runGit(repoPath, [
      'log',
      '--format=%H%x09%h%x09%s%x09%an%x09%cI',
      `${base}..${head}`,
    ]),
  ])

  if (numstatR.code !== 0) {
    throw new Error(numstatR.stderr || 'Failed to compute diff stats')
  }
  if (nameStatusR.code !== 0) {
    throw new Error(nameStatusR.stderr || 'Failed to list changed files')
  }

  const stats = new Map<string, { additions: number; deletions: number }>()
  for (const line of numstatR.stdout.split('\n')) {
    if (!line.trim()) continue
    const parts = line.split('\t')
    if (parts.length < 3) continue
    const [addStr, delStr, ...pathParts] = parts
    const additions = addStr === '-' ? 0 : Number.parseInt(addStr, 10) || 0
    const deletions = delStr === '-' ? 0 : Number.parseInt(delStr, 10) || 0
    // renames: old => new appears as two path fields sometimes with tab
    const filePath =
      pathParts.length >= 2 ? pathParts[pathParts.length - 1] : pathParts[0]
    stats.set(filePath, { additions, deletions })
  }

  const files: FileChange[] = []
  for (const line of nameStatusR.stdout.split('\n')) {
    if (!line.trim()) continue
    const parts = line.split('\t')
    const statusCode = parts[0] ?? ''
    const status = mapStatus(statusCode)
    let pathName: string
    let oldPath: string | undefined
    if ((status === 'renamed' || status === 'copied') && parts.length >= 3) {
      oldPath = parts[1]
      pathName = parts[2]
    } else {
      pathName = parts[1] ?? ''
    }
    if (!pathName) continue
    const s = stats.get(pathName) ?? { additions: 0, deletions: 0 }
    files.push({
      path: pathName,
      status,
      additions: s.additions,
      deletions: s.deletions,
      oldPath,
    })
  }

  files.sort((a, b) => a.path.localeCompare(b.path))

  let ahead = 0
  let behind = 0
  if (aheadBehindR.code === 0) {
    const [left, right] = aheadBehindR.stdout.trim().split(/\s+/)
    behind = Number.parseInt(left ?? '0', 10) || 0
    ahead = Number.parseInt(right ?? '0', 10) || 0
  }

  const commits = logR.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [sha, shortSha, subject, author, date] = line.split('\t')
      return { sha, shortSha, subject, author, date }
    })

  const additions = files.reduce((n, f) => n + f.additions, 0)
  const deletions = files.reduce((n, f) => n + f.deletions, 0)

  return {
    base,
    head,
    baseSha,
    headSha,
    mergeBase,
    ahead,
    behind,
    files,
    additions,
    deletions,
    fileCount: files.length,
    commits,
  }
}

export type DiffLine = {
  type: 'context' | 'add' | 'del' | 'hunk' | 'meta'
  oldNumber: number | null
  newNumber: number | null
  text: string
}

export type FileDiff = {
  path: string
  oldPath?: string
  status: FileChange['status']
  language: string
  hunks: Array<{
    header: string
    lines: DiffLine[]
  }>
  raw: string
}

function guessLanguage(filePath: string): string {
  const base = filePath.split('/').pop() ?? filePath
  const lower = base.toLowerCase()
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : ''
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    json: 'json',
    md: 'markdown',
    css: 'css',
    scss: 'scss',
    html: 'xml',
    htm: 'xml',
    svg: 'xml',
    py: 'python',
    rb: 'ruby',
    go: 'go',
    rs: 'rust',
    java: 'java',
    kt: 'kotlin',
    c: 'c',
    h: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    yml: 'yaml',
    yaml: 'yaml',
    toml: 'toml',
    sql: 'sql',
    php: 'php',
    swift: 'swift',
    dockerfile: 'dockerfile',
  }
  if (lower === 'dockerfile') return 'dockerfile'
  if (lower === 'makefile') return 'makefile'
  return map[ext] ?? 'plaintext'
}

function parseUnifiedDiff(raw: string, pathName: string): FileDiff['hunks'] {
  const lines = raw.split('\n')
  const hunks: FileDiff['hunks'] = []
  let current: FileDiff['hunks'][number] | null = null
  let oldNo = 0
  let newNo = 0

  for (const line of lines) {
    if (line.startsWith('diff --git') || line.startsWith('index ') ||
        line.startsWith('--- ') || line.startsWith('+++ ') ||
        line.startsWith('new file') || line.startsWith('deleted file') ||
        line.startsWith('similarity index') || line.startsWith('rename from') ||
        line.startsWith('rename to') || line.startsWith('old mode') ||
        line.startsWith('new mode')) {
      continue
    }

    if (line.startsWith('@@')) {
      const match = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/.exec(line)
      oldNo = match ? Number.parseInt(match[1], 10) : 0
      newNo = match ? Number.parseInt(match[2], 10) : 0
      current = { header: line, lines: [] }
      hunks.push(current)
      current.lines.push({
        type: 'hunk',
        oldNumber: null,
        newNumber: null,
        text: line,
      })
      continue
    }

    if (!current) {
      // Binary or empty — ignore preamble
      continue
    }

    if (line.startsWith('+')) {
      current.lines.push({
        type: 'add',
        oldNumber: null,
        newNumber: newNo++,
        text: line.slice(1),
      })
    } else if (line.startsWith('-')) {
      current.lines.push({
        type: 'del',
        oldNumber: oldNo++,
        newNumber: null,
        text: line.slice(1),
      })
    } else if (line.startsWith('\\')) {
      current.lines.push({
        type: 'meta',
        oldNumber: null,
        newNumber: null,
        text: line,
      })
    } else {
      // context (leading space) or empty
      const text = line.startsWith(' ') ? line.slice(1) : line
      current.lines.push({
        type: 'context',
        oldNumber: oldNo++,
        newNumber: newNo++,
        text,
      })
    }
  }

  // If git returned nothing useful, still return empty hunks for deleted/added binaries
  void pathName
  return hunks
}

export async function getFileDiff(
  repoPath: string,
  baseRaw: string,
  headRaw: string,
  fileRaw: string,
): Promise<FileDiff> {
  const base = assertSafeRef(baseRaw, 'base')
  const head = assertSafeRef(headRaw, 'head')
  const filePath = assertSafeRepoFile(fileRaw)

  const nameStatus = await runGit(repoPath, [
    'diff',
    '--name-status',
    '-M',
    `${base}...${head}`,
    '--',
    filePath,
  ])

  let status: FileChange['status'] = 'modified'
  let oldPath: string | undefined
  const statusLine = nameStatus.stdout.trim().split('\n')[0]
  if (statusLine) {
    const parts = statusLine.split('\t')
    status = mapStatus(parts[0] ?? '')
    if ((status === 'renamed' || status === 'copied') && parts.length >= 3) {
      oldPath = parts[1]
    }
  }

  const diffR = await runGit(repoPath, [
    'diff',
    '--unified=3',
    '--find-renames',
    `${base}...${head}`,
    '--',
    filePath,
  ])

  if (diffR.code !== 0) {
    throw new Error(diffR.stderr || `Failed to diff ${filePath}`)
  }

  const raw = diffR.stdout
  const hunks = parseUnifiedDiff(raw, filePath)

  return {
    path: filePath,
    oldPath,
    status,
    language: guessLanguage(filePath),
    hunks,
    raw,
  }
}

export async function getAllDiffs(
  repoPath: string,
  baseRaw: string,
  headRaw: string,
  files: string[],
): Promise<FileDiff[]> {
  const results: FileDiff[] = []
  // Sequential to avoid spawning a storm; files lists are usually modest
  for (const file of files) {
    results.push(await getFileDiff(repoPath, baseRaw, headRaw, file))
  }
  return results
}
