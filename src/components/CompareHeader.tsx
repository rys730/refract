import type { BranchInfo, CompareSummary, ViewMode } from '../lib/types'

type Props = {
  repoPath: string
  branches: BranchInfo[]
  base: string
  head: string
  summary: CompareSummary | null
  viewMode: ViewMode
  onBase: (v: string) => void
  onHead: (v: string) => void
  onViewMode: (v: ViewMode) => void
  onSwap: () => void
  onChangeRepo: () => void
  loading?: boolean
}

function shorten(path: string) {
  const parts = path.split('/')
  if (parts.length <= 3) return path
  return `…/${parts.slice(-3).join('/')}`
}

export function CompareHeader({
  repoPath,
  branches,
  base,
  head,
  summary,
  viewMode,
  onBase,
  onHead,
  onViewMode,
  onSwap,
  onChangeRepo,
  loading,
}: Props) {
  return (
    <header className="compare-header">
      <div className="compare-top">
        <div className="compare-brand-row">
          <button type="button" className="brand-link" onClick={onChangeRepo}>
            Refract
          </button>
          <span className="repo-chip" title={repoPath}>
            {shorten(repoPath)}
          </span>
        </div>

        <div className="view-toggle" role="group" aria-label="Diff view mode">
          <button
            type="button"
            className={viewMode === 'unified' ? 'active' : ''}
            onClick={() => onViewMode('unified')}
          >
            Unified
          </button>
          <button
            type="button"
            className={viewMode === 'split' ? 'active' : ''}
            onClick={() => onViewMode('split')}
          >
            Split
          </button>
        </div>
      </div>

      <div className="ref-row">
        <label className="ref-field">
          <span>Base</span>
          <select value={base} onChange={(e) => onBase(e.target.value)} disabled={loading}>
            {branches.map((b) => (
              <option key={`base-${b.name}`} value={b.name}>
                {b.name}
                {b.isDefault ? ' (default)' : ''}
                {b.current ? ' ●' : ''}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="swap-btn"
          onClick={onSwap}
          aria-label="Swap base and head"
          title="Swap"
        >
          ⇄
        </button>

        <label className="ref-field">
          <span>Compare</span>
          <select value={head} onChange={(e) => onHead(e.target.value)} disabled={loading}>
            {branches.map((b) => (
              <option key={`head-${b.name}`} value={b.name}>
                {b.name}
                {b.isDefault ? ' (default)' : ''}
                {b.current ? ' ●' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {summary ? (
        <div className="compare-meta">
          <p className="compare-range">
            <code>{summary.base}</code>
            <span className="ellipsis">...</span>
            <code>{summary.head}</code>
          </p>
          <ul className="stat-pills">
            <li>
              <strong>{summary.fileCount}</strong> file
              {summary.fileCount === 1 ? '' : 's'}
            </li>
            <li className="add">+{summary.additions}</li>
            <li className="del">−{summary.deletions}</li>
            <li>
              {summary.ahead} commit{summary.ahead === 1 ? '' : 's'} ahead
            </li>
          </ul>
          {summary.commits[0] ? (
            <p className="latest-commit">
              <span className="sha">{summary.commits[0].shortSha}</span>
              {summary.commits[0].subject}
              <span className="author"> · {summary.commits[0].author}</span>
            </p>
          ) : (
            <p className="latest-commit muted">No commits on head relative to base</p>
          )}
        </div>
      ) : null}
    </header>
  )
}
