import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { highlightLine } from '../lib/highlight'
import type { DiffLine, FileChange, FileDiff, ViewMode } from '../lib/types'

type Props = {
  fileMeta: FileChange
  diff: FileDiff | undefined
  viewMode: ViewMode
  defaultOpen?: boolean
  loading?: boolean
}

function statusLabel(status: FileChange['status']) {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function LineRow({
  line,
  language,
  mode,
}: {
  line: DiffLine
  language: string
  mode: 'unified' | 'left' | 'right'
}) {
  const html = useMemo(
    () => highlightLine(line.text, language),
    [line.text, language],
  )

  if (line.type === 'hunk') {
    return (
      <div className="diff-line hunk">
        <span className="gutter" />
        <span className="gutter" />
        <pre className="code">{line.text}</pre>
      </div>
    )
  }

  if (mode === 'left') {
    if (line.type === 'add') {
      return (
        <div className="diff-line empty">
          <span className="gutter" />
          <pre className="code" />
        </div>
      )
    }
    return (
      <div className={`diff-line ${line.type}`}>
        <span className="gutter">{line.oldNumber ?? ''}</span>
        <pre className="code" dangerouslySetInnerHTML={{ __html: html || ' ' }} />
      </div>
    )
  }

  if (mode === 'right') {
    if (line.type === 'del') {
      return (
        <div className="diff-line empty">
          <span className="gutter" />
          <pre className="code" />
        </div>
      )
    }
    return (
      <div className={`diff-line ${line.type}`}>
        <span className="gutter">{line.newNumber ?? ''}</span>
        <pre className="code" dangerouslySetInnerHTML={{ __html: html || ' ' }} />
      </div>
    )
  }

  const marker =
    line.type === 'add' ? '+' : line.type === 'del' ? '−' : line.type === 'meta' ? '\\' : ' '

  return (
    <div className={`diff-line ${line.type}`}>
      <span className="gutter old">{line.oldNumber ?? ''}</span>
      <span className="gutter new">{line.newNumber ?? ''}</span>
      <span className="marker" aria-hidden>
        {marker}
      </span>
      <pre className="code" dangerouslySetInnerHTML={{ __html: html || ' ' }} />
    </div>
  )
}

export function FileDiffPanel({
  fileMeta,
  diff,
  viewMode,
  defaultOpen = true,
  loading,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const id = `file-${fileMeta.path.replace(/[^\w]+/g, '-')}`

  return (
    <article className="file-panel" id={id}>
      <header className="file-panel-head sticky-head">
        <button
          type="button"
          className="collapse-btn"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={`chev ${open ? 'open' : ''}`} aria-hidden>
            ▸
          </span>
          <span className={`status-pill status-${fileMeta.status}`}>
            {statusLabel(fileMeta.status)}
          </span>
          <span className="path">
            {fileMeta.oldPath ? (
              <>
                <span className="old-path">{fileMeta.oldPath}</span>
                <span className="arrow"> → </span>
              </>
            ) : null}
            {fileMeta.path}
          </span>
          <span className="file-stats">
            <span className="add">+{fileMeta.additions}</span>
            <span className="del">−{fileMeta.deletions}</span>
          </span>
        </button>
      </header>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            className="file-panel-body"
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {loading && !diff ? (
              <p className="diff-loading">Loading diff…</p>
            ) : null}
            {diff && diff.hunks.length === 0 ? (
              <p className="diff-empty">
                No textual diff (binary file or empty change).
              </p>
            ) : null}
            {diff
              ? diff.hunks.map((hunk, hi) =>
                  viewMode === 'split' ? (
                    <div className="hunk split-hunk" key={`${diff.path}-h${hi}`}>
                      <div className="split-col">
                        <div className="split-label">Base</div>
                        {hunk.lines.map((line, li) => (
                          <LineRow
                            key={`L-${hi}-${li}`}
                            line={line}
                            language={diff.language}
                            mode="left"
                          />
                        ))}
                      </div>
                      <div className="split-col">
                        <div className="split-label">Head</div>
                        {hunk.lines.map((line, li) => (
                          <LineRow
                            key={`R-${hi}-${li}`}
                            line={line}
                            language={diff.language}
                            mode="right"
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="hunk" key={`${diff.path}-h${hi}`}>
                      {hunk.lines.map((line, li) => (
                        <LineRow
                          key={`${hi}-${li}`}
                          line={line}
                          language={diff.language}
                          mode="unified"
                        />
                      ))}
                    </div>
                  ),
                )
              : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  )
}
