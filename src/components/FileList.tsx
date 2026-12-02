import { motion } from 'framer-motion'
import type { FileChange } from '../lib/types'

type Props = {
  files: FileChange[]
  activePath: string | null
  onSelect: (path: string) => void
  open?: boolean
  onToggle?: () => void
}

function statusLetter(status: FileChange['status']) {
  switch (status) {
    case 'added':
      return 'A'
    case 'deleted':
      return 'D'
    case 'renamed':
      return 'R'
    case 'copied':
      return 'C'
    default:
      return 'M'
  }
}

function basename(path: string) {
  const i = path.lastIndexOf('/')
  return i >= 0 ? path.slice(i + 1) : path
}

function dirname(path: string) {
  const i = path.lastIndexOf('/')
  return i >= 0 ? path.slice(0, i) : ''
}

export function FileList({ files, activePath, onSelect, open = true, onToggle }: Props) {
  return (
    <aside className={`file-list ${open ? 'open' : 'closed'}`}>
      <div className="file-list-head">
        <h2>Files changed</h2>
        <span className="count">{files.length}</span>
        {onToggle ? (
          <button type="button" className="drawer-toggle" onClick={onToggle}>
            {open ? 'Hide' : 'Show'}
          </button>
        ) : null}
      </div>
      {open ? (
        <nav className="file-nav" aria-label="Changed files">
          {files.map((file, index) => {
            const dir = dirname(file.path)
            const name = basename(file.path)
            return (
              <motion.button
                key={file.path}
                type="button"
                className={`file-item status-${file.status}${activePath === file.path ? ' active' : ''}`}
                onClick={() => onSelect(file.path)}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.35), duration: 0.28 }}
              >
                <span className="status-badge" aria-label={file.status}>
                  {statusLetter(file.status)}
                </span>
                <span className="file-name-block">
                  <span className="file-name">{name}</span>
                  {dir ? <span className="file-dir">{dir}</span> : null}
                </span>
                <span className="file-stats">
                  {file.additions > 0 ? (
                    <span className="add">+{file.additions}</span>
                  ) : null}
                  {file.deletions > 0 ? (
                    <span className="del">−{file.deletions}</span>
                  ) : null}
                </span>
              </motion.button>
            )
          })}
        </nav>
      ) : null}
    </aside>
  )
}
