import { lazy, type ComponentType } from 'react'

const KEY = 'observi-chunk-reload'

function getFlag() {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return String(Date.now()) // storage unavailable → never auto-reload (avoids loops)
  }
}
function setFlag(v: string) {
  try {
    sessionStorage.setItem(KEY, v)
  } catch {
    /* ignore */
  }
}

/** A failure within this window of the last auto-reload is rethrown instead of reloading again. */
const RELOAD_GUARD_MS = 30_000

/**
 * React.lazy that survives redeploys: if a chunk from an old index.html no
 * longer exists, reload the page to fetch the new asset manifest. The reload
 * is rate-limited (sessionStorage timestamp) and the guard is not cleared by
 * other chunks loading fine, otherwise one permanently missing chunk would
 * reload the page forever. Failures inside the window go to the error boundary.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithReload<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await factory()
    } catch (err) {
      const last = Number(getFlag())
      if (!(Date.now() - last < RELOAD_GUARD_MS)) {
        setFlag(String(Date.now()))
        window.location.reload()
        return new Promise<never>(() => {}) // keep suspended until reload
      }
      throw err
    }
  })
}
