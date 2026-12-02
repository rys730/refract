import type { BranchInfo, CompareSummary, DiscoveredRepo, FileDiff } from './types'

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string }
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error || `Request failed (${res.status})`,
    )
  }
  return data
}

export async function fetchConfig(): Promise<{
  allowedRoot: string
  defaultRepo: string
}> {
  const res = await fetch('/api/config')
  return parseJson(res)
}

export async function fetchRepos(): Promise<{
  root: string
  count: number
  repos: DiscoveredRepo[]
}> {
  const res = await fetch('/api/repos')
  return parseJson(res)
}

export async function validateRepo(repo: string): Promise<{ repoPath: string }> {
  const res = await fetch('/api/repo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repo }),
  })
  return parseJson(res)
}

export async function fetchBranches(repo: string): Promise<{
  repoPath: string
  branches: BranchInfo[]
  head: string
  defaultBranch: string
}> {
  const params = new URLSearchParams({ repo })
  const res = await fetch(`/api/branches?${params}`)
  return parseJson(res)
}

export async function fetchCompare(
  repo: string,
  base: string,
  head: string,
): Promise<CompareSummary> {
  const params = new URLSearchParams({ repo, base, head })
  const res = await fetch(`/api/compare?${params}`)
  return parseJson(res)
}

export async function fetchDiffs(
  repo: string,
  base: string,
  head: string,
  file?: string,
): Promise<{ repoPath: string; diffs: FileDiff[] }> {
  const params = new URLSearchParams({ repo, base, head })
  if (file) params.set('file', file)
  const res = await fetch(`/api/diff?${params}`)
  return parseJson(res)
}
