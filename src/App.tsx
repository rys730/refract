import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CompareHeader } from './components/CompareHeader'
import { FileDiffPanel } from './components/FileDiffPanel'
import { FileList } from './components/FileList'
import { RepoPicker } from './components/RepoPicker'
import {
  fetchBranches,
  fetchCompare,
  fetchConfig,
  fetchDiffs,
  validateRepo,
} from './lib/api'
import type {
  BranchInfo,
  CompareSummary,
  FileDiff,
  ViewMode,
} from './lib/types'

type Phase = 'boot' | 'pick' | 'compare'

export default function App() {
  const [phase, setPhase] = useState<Phase>('boot')
  const [allowedRoot, setAllowedRoot] = useState('')
  const [defaultRepo, setDefaultRepo] = useState('')
  const [repoPath, setRepoPath] = useState('')
  const [branches, setBranches] = useState<BranchInfo[]>([])
  const [base, setBase] = useState('')
  const [head, setHead] = useState('')
  const [summary, setSummary] = useState<CompareSummary | null>(null)
  const [diffs, setDiffs] = useState<Record<string, FileDiff>>({})
  const [viewMode, setViewMode] = useState<ViewMode>('unified')
  const [activePath, setActivePath] = useState<string | null>(null)
  const [fileDrawerOpen, setFileDrawerOpen] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loadingDiffs, setLoadingDiffs] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const cfg = await fetchConfig()
        if (cancelled) return
        setAllowedRoot(cfg.allowedRoot)
        setDefaultRepo(cfg.defaultRepo)
        setPhase('pick')
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load config')
        setPhase('pick')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const openRepo = useCallback(async (path: string) => {
    setBusy(true)
    setError(null)
    try {
      const { repoPath: resolved } = await validateRepo(path)
      try {
        localStorage.setItem('refract:lastRepo', resolved)
      } catch {
        // ignore
      }
      const branchData = await fetchBranches(resolved)
      setRepoPath(resolved)
      setBranches(branchData.branches)
      const nextHead = branchData.head !== 'HEAD' ? branchData.head : branchData.branches[0]?.name ?? ''
      const nextBase =
        branchData.defaultBranch !== nextHead
          ? branchData.defaultBranch
          : branchData.branches.find((b) => b.name !== nextHead)?.name ??
            branchData.defaultBranch
      setBase(nextBase)
      setHead(nextHead)
      setPhase('compare')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open repository')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (phase !== 'compare' || !repoPath || !base || !head) return
    let cancelled = false
    ;(async () => {
      setBusy(true)
      setError(null)
      setDiffs({})
      try {
        const cmp = await fetchCompare(repoPath, base, head)
        if (cancelled) return
        setSummary(cmp)
        setActivePath(cmp.files[0]?.path ?? null)
        setLoadingDiffs(true)
        const { diffs: all } = await fetchDiffs(repoPath, base, head)
        if (cancelled) return
        const map: Record<string, FileDiff> = {}
        for (const d of all) map[d.path] = d
        setDiffs(map)
      } catch (err) {
        if (cancelled) return
        setSummary(null)
        setError(err instanceof Error ? err.message : 'Compare failed')
      } finally {
        if (!cancelled) {
          setBusy(false)
          setLoadingDiffs(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [phase, repoPath, base, head])

  const jumpToFile = useCallback((path: string) => {
    setActivePath(path)
    const el = document.getElementById(`file-${path.replace(/[^\w]+/g, '-')}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const swapRefs = useCallback(() => {
    setBase(head)
    setHead(base)
  }, [base, head])

  const emptyCompare = useMemo(
    () => summary && summary.fileCount === 0,
    [summary],
  )

  if (phase === 'boot') {
    return (
      <div className="boot-screen">
        <p className="brand">Refract</p>
        <p className="muted">Starting…</p>
      </div>
    )
  }

  return (
    <div className={`app phase-${phase}`}>
      <AnimatePresence mode="wait">
        {phase === 'pick' ? (
          <motion.div
            key="pick"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35 }}
          >
            <RepoPicker
              initialPath={defaultRepo}
              allowedRoot={allowedRoot || '…'}
              busy={busy}
              error={error}
              onOpen={openRepo}
            />
          </motion.div>
        ) : (
          <motion.div
            key="compare"
            className="compare-shell"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <CompareHeader
              repoPath={repoPath}
              branches={branches}
              base={base}
              head={head}
              summary={summary}
              viewMode={viewMode}
              onBase={setBase}
              onHead={setHead}
              onViewMode={setViewMode}
              onSwap={swapRefs}
              onChangeRepo={() => {
                setPhase('pick')
                setSummary(null)
                setDiffs({})
                setError(null)
              }}
              loading={busy}
            />

            {error ? (
              <p className="banner-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="compare-body">
              <FileList
                files={summary?.files ?? []}
                activePath={activePath}
                onSelect={jumpToFile}
                open={fileDrawerOpen}
                onToggle={() => setFileDrawerOpen((v) => !v)}
              />

              <main className="diff-main">
                {busy && !summary ? (
                  <p className="diff-loading">Comparing refs…</p>
                ) : null}
                {emptyCompare ? (
                  <div className="empty-state">
                    <h2>No file changes</h2>
                    <p>
                      <code>{base}</code> and <code>{head}</code> have the same
                      tree for this three-dot compare.
                    </p>
                  </div>
                ) : null}
                {summary?.files.map((file, index) => (
                  <FileDiffPanel
                    key={file.path}
                    fileMeta={file}
                    diff={diffs[file.path]}
                    viewMode={viewMode}
                    defaultOpen={index < 8}
                    loading={loadingDiffs}
                  />
                ))}
              </main>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
