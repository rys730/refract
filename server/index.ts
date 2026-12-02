import cors from 'cors'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { discoverGitRepos } from './discoverRepos.ts'
import {
  compareRefs,
  getAllDiffs,
  getFileDiff,
  listBranches,
} from './git.ts'
import { getAllowedRoot, resolveRepoPath } from './pathSecurity.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number.parseInt(process.env.PORT ?? '8787', 10)
const DEFAULT_REPO =
  process.env.DIFF_VIEWER_REPO?.trim() ||
  path.resolve(__dirname, '../sample-repo')

const app = express()
app.use(cors({ origin: true }))
app.use(express.json({ limit: '32kb' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, root: getAllowedRoot() })
})

app.get('/api/config', (_req, res) => {
  res.json({
    allowedRoot: getAllowedRoot(),
    defaultRepo: DEFAULT_REPO,
  })
})

app.get('/api/repos', (_req, res) => {
  try {
    const root = getAllowedRoot()
    const repos = discoverGitRepos(root)
    res.json({
      root,
      count: repos.length,
      repos,
    })
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to discover repositories',
    })
  }
})

app.post('/api/repo', (req, res) => {
  const repo = String(req.body?.repo ?? '')
  const resolved = resolveRepoPath(repo)
  if (!resolved.ok) {
    res.status(400).json({ error: resolved.error })
    return
  }
  res.json({ repoPath: resolved.repoPath })
})

app.get('/api/branches', async (req, res) => {
  try {
    const resolved = resolveRepoPath(String(req.query.repo ?? ''))
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error })
      return
    }
    const data = await listBranches(resolved.repoPath)
    res.json({ repoPath: resolved.repoPath, ...data })
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to list branches',
    })
  }
})

app.get('/api/compare', async (req, res) => {
  try {
    const resolved = resolveRepoPath(String(req.query.repo ?? ''))
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error })
      return
    }
    const base = String(req.query.base ?? '')
    const head = String(req.query.head ?? '')
    const summary = await compareRefs(resolved.repoPath, base, head)
    res.json({ repoPath: resolved.repoPath, ...summary })
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Compare failed',
    })
  }
})

app.get('/api/diff', async (req, res) => {
  try {
    const resolved = resolveRepoPath(String(req.query.repo ?? ''))
    if (!resolved.ok) {
      res.status(400).json({ error: resolved.error })
      return
    }
    const base = String(req.query.base ?? '')
    const head = String(req.query.head ?? '')
    const file = req.query.file != null ? String(req.query.file) : ''

    if (file) {
      const diff = await getFileDiff(resolved.repoPath, base, head, file)
      res.json({ repoPath: resolved.repoPath, diffs: [diff] })
      return
    }

    const summary = await compareRefs(resolved.repoPath, base, head)
    const diffs = await getAllDiffs(
      resolved.repoPath,
      base,
      head,
      summary.files.map((f) => f.path),
    )
    res.json({ repoPath: resolved.repoPath, diffs })
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Diff failed',
    })
  }
})

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Diff viewer API on http://127.0.0.1:${PORT}`)
  console.log(`Allowed root: ${getAllowedRoot()}`)
  console.log(`Default repo: ${DEFAULT_REPO}`)
})
