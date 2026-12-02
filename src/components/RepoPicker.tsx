import { motion } from 'framer-motion'
import { useState, type FormEvent } from 'react'

type Props = {
  initialPath: string
  allowedRoot: string
  busy?: boolean
  error?: string | null
  onOpen: (path: string) => void
}

export function RepoPicker({
  initialPath,
  allowedRoot,
  busy,
  error,
  onOpen,
}: Props) {
  const [path, setPath] = useState(initialPath)

  function submit(e: FormEvent) {
    e.preventDefault()
    onOpen(path.trim())
  }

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
          Point at a local git repository and compare branches like a pull
          request — without leaving your machine.
        </p>

        <form className="repo-form" onSubmit={submit}>
          <label className="repo-label" htmlFor="repo-path">
            Repository path
          </label>
          <div className="repo-row">
            <input
              id="repo-path"
              className="repo-input"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/path/to/repo"
              spellCheck={false}
              autoComplete="off"
              disabled={busy}
            />
            <button className="btn-primary" type="submit" disabled={busy || !path.trim()}>
              {busy ? 'Opening…' : 'Open repo'}
            </button>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <p className="repo-hint">
            Readable under <code>{allowedRoot}</code>
          </p>
        </form>
      </motion.div>
    </section>
  )
}
