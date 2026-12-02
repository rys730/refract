import { motion } from 'framer-motion'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { fetchRepos } from '../lib/api'
import type { DiscoveredRepo } from '../lib/types'

const LAST_REPO_KEY = 'refract:lastRepo'

type Props = {
  initialPath: string
  allowedRoot: string
  busy?: boolean
  error?: string | null
  onOpen: (path: string) => void
}

function pickDefault(
  repos: DiscoveredRepo[],
  preferred: string,
): string {
  if (repos.length === 0) return ''
  const last =
    typeof window !== 'undefined' ? localStorage.getItem(LAST_REPO_KEY) : null
  if (last && repos.some((r) => r.path === last)) return last
  if (preferred && repos.some((r) => r.path === preferred)) return preferred
  const sample = repos.find((r) => r.name === 'sample-repo')
  if (sample) return sample.path
  return repos[0].path
}

function shortenPath(full: string, root: string): string {
  if (root && (full === root || full.startsWith(root + '/'))) {
    const rest = full.slice(root.length).replace(/^\//, '')
    return rest || full
  }
  const parts = full.split('/')
  if (parts.length <= 4) return full
  return `…/${parts.slice(-3).join('/')}`
}

export function RepoPicker({
  initialPath,
  allowedRoot,
  busy,
  error,
  onOpen,
}: Props) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [repos, setRepos] = useState<DiscoveredRepo[]>([])
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [loadingRepos, setLoadingRepos] = useState(true)
  const [scanError, setScanError] = useState<string | null>(null)
  const [highlight, setHighlight] = useState(0)

  const loadRepos = useCallback(async () => {
    setLoadingRepos(true)
    setScanError(null)
    try {
      const data = await fetchRepos()
      setRepos(data.repos)
      setSelected((prev) => {
        const next = pickDefault(data.repos, prev || initialPath)
        return next
      })
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Failed to scan repositories',
      )
    } finally {
      setLoadingRepos(false)
    }
  }, [initialPath])

  useEffect(() => {
    void loadRepos()
  }, [loadRepos])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return repos
    return repos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.path.toLowerCase().includes(q),
    )
  }, [repos, query])

  const activeHighlight =
    filtered.length === 0 ? 0 : Math.min(highlight, filtered.length - 1)

  const selectedRepo = repos.find((r) => r.path === selected) ?? null

  function choose(path: string) {
    setSelected(path)
    setQuery('')
    setOpen(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const path = selected.trim()
    if (!path) return
    try {
      localStorage.setItem(LAST_REPO_KEY, path)
    } catch {
      // ignore quota / private mode
    }
    onOpen(path)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true)
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setQuery('')
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((i) => Math.max(i - 1, 0))
      return
    }
    if (e.key === 'Enter' && open && filtered[activeHighlight]) {
      e.preventDefault()
      choose(filtered[activeHighlight].path)
    }
  }

  const displayValue = open
    ? query
    : selectedRepo
      ? `${selectedRepo.name} — ${shortenPath(selectedRepo.path, allowedRoot)}`
      : ''

  return (
    <section className="hero">
      <div className="hero-atmosphere" aria-hidden />
      <motion.div
        className="hero-inner"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="brand">Refract</p>
        <h1 className="hero-title">See every change between two refs.</h1>
        <p className="hero-lede">
          Pick a local git repository and compare branches like a pull request
          — without leaving your machine.
        </p>

        <form className="repo-form" onSubmit={submit}>
          <div className="repo-label-row">
            <label className="repo-label" htmlFor="repo-search">
              Repository
            </label>
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => void loadRepos()}
              disabled={loadingRepos || busy}
            >
              {loadingRepos ? 'Scanning…' : 'Rescan'}
            </button>
          </div>

          <div className="repo-row">
            <div className={`repo-combobox ${open ? 'open' : ''}`}>
              <input
                ref={inputRef}
                id="repo-search"
                className="repo-input"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={
                  open && filtered[activeHighlight]
                    ? `${listId}-opt-${activeHighlight}`
                    : undefined
                }
                value={displayValue}
                placeholder={
                  loadingRepos
                    ? 'Scanning for git repos…'
                    : repos.length
                      ? 'Search repositories…'
                      : 'No repositories found'
                }
                spellCheck={false}
                autoComplete="off"
                disabled={busy || (loadingRepos && repos.length === 0)}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHighlight(0)
                  setOpen(true)
                }}
                onFocus={() => {
                  setOpen(true)
                  setQuery('')
                  setHighlight(0)
                }}
                onBlur={() => {
                  // Allow option click to register before closing
                  window.setTimeout(() => setOpen(false), 120)
                }}
                onKeyDown={onKeyDown}
              />
              {open ? (
                <ul id={listId} className="repo-menu" role="listbox">
                  {filtered.length === 0 ? (
                    <li className="repo-menu-empty">No matches</li>
                  ) : (
                    filtered.map((repo, index) => (
                      <li key={repo.path} role="presentation">
                        <button
                          type="button"
                          id={`${listId}-opt-${index}`}
                          role="option"
                          aria-selected={repo.path === selected}
                          className={`repo-option ${
                            index === activeHighlight ? 'highlight' : ''
                          } ${repo.path === selected ? 'selected' : ''}`}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setHighlight(index)}
                          onClick={() => choose(repo.path)}
                        >
                          <span className="repo-option-name">{repo.name}</span>
                          <span className="repo-option-path">
                            {shortenPath(repo.path, allowedRoot)}
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
            <button
              className="btn-primary"
              type="submit"
              disabled={busy || !selected}
            >
              {busy ? 'Opening…' : 'Open repo'}
            </button>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          {scanError ? (
            <p className="form-error" role="alert">
              {scanError}
            </p>
          ) : null}
          <p className="repo-hint">
            {loadingRepos
              ? `Scanning under ${allowedRoot}…`
              : `${repos.length} repo${repos.length === 1 ? '' : 's'} under `}
            {!loadingRepos ? <code>{allowedRoot}</code> : null}
          </p>
        </form>
      </motion.div>
    </section>
  )
}
