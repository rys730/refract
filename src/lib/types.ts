export type BranchInfo = {
  name: string
  current: boolean
  isDefault: boolean
}

export type FileChange = {
  path: string
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied' | 'typechange' | 'unknown'
  additions: number
  deletions: number
  oldPath?: string
}

export type CompareSummary = {
  repoPath: string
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

export type ViewMode = 'unified' | 'split'

export type DiscoveredRepo = {
  path: string
  name: string
}
