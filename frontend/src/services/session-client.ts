// Keep the verified WordPress nonce in memory only. Never persist user data.
export const SESSION_INVALIDATED = "bca:session-invalidated"
let nonce: string | null = null
let generation = 0

export function setVerifiedSessionNonce(value: string | null) {
  if (nonce !== value) generation++
  nonce = value
}
export function getVerifiedSessionNonce() { return nonce }

// Do not retry mutations automatically. A stale tab must not issue requests
// under a different WordPress login, even when cookies have changed.
export async function authenticatedFetch(input: string, options: RequestInit = {}) {
  const wordpress = (import.meta.env.VITE_APP_BASE ?? "/") !== "/" || Boolean(document.querySelector('meta[name="bca-wp-nonce"]'))
  if (wordpress && !nonce) throw new Error("The application session is not connected.")
  const capturedGeneration = generation
  const headers = new Headers(options.headers)
  if (nonce) headers.set("X-BCA-WP-Nonce", nonce)
  const response = await fetch(input, { ...options, headers })
  if (capturedGeneration !== generation) {
    throw new Error("The application session changed. Please reload this view.")
  }
  if (response.status === 401) {
    window.dispatchEvent(new Event(SESSION_INVALIDATED))
  }
  return response
}
