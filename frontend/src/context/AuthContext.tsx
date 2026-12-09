import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { getVerifiedSessionNonce, setVerifiedSessionNonce, SESSION_INVALIDATED } from "@/services/session-client"

const API_URL =
  import.meta.env.VITE_API_URL ??
  "/api"

const APP_BASE =
  import.meta.env.VITE_APP_BASE ??
  "/"

export const WORDPRESS_SSO_ENABLED =
  APP_BASE !== "/" || Boolean(getWordPressAuthNonce())

export function wordpressLoginUrl() {
  const login = new URL('/wp-login.php', window.location.origin)
  login.searchParams.set('redirect_to', new URL(APP_BASE.replace(/\/$/, '') + '/', window.location.origin).href)
  login.searchParams.set('reauth', '1')
  return login.href
}

/**
 * WordPress renders this nonce server-side into the app shell.
 * It is tied to the active WordPress login session and must be sent
 * for both SSO refresh and logout.
 */
function getWordPressAuthNonce(): string | null {
  if (typeof document === "undefined") {
    return null
  }

  return document
    .querySelector<HTMLMetaElement>(
      'meta[name="bca-wp-nonce"]',
    )
    ?.content ?? null
}

function wordpressAuthHeaders(): HeadersInit {
  const nonce = getVerifiedSessionNonce() ?? getWordPressAuthNonce()
  return nonce
    ? { "X-BCA-WP-Nonce": nonce }
    : {}
}

// Bound the complete session handshake, including response-body parsing.
// The WordPress exchange itself permits a 20-second upstream request.
const SESSION_TIMEOUT_MS = 30_000

async function sessionJson<T>(
  endpoint: string,
  stage: string,
  deadline: number,
  options: RequestInit = {},
  allowUnauthorized = false,
): Promise<T | null> {
  const remaining = deadline - Date.now()
  const timeoutMessage = stage + " timed out. Please retry the connection."
  if (remaining <= 0) throw new Error(timeoutMessage)
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(timeoutMessage))
      controller.abort()
    }, remaining)
  })
  const request = async (): Promise<T | null> => {
    let response: Response
    try {
      response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      })
    } catch {
      if (controller.signal.aborted) throw new Error(timeoutMessage)
      throw new Error(stage + " could not reach the server.")
    }
    if (allowUnauthorized && response.status === 401) return null
    if (!response.ok) throw new Error(stage + " failed (HTTP " + response.status + ").")
    try {
      return await response.json() as T
    } catch {
      if (controller.signal.aborted) throw new Error(timeoutMessage)
      throw new Error(stage + " returned an invalid response.")
    }
  }
  try {
    return await Promise.race([request(), timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export type CampaignRole =
  | "MAKER"
  | "CHECKER"
  | "ADMIN"

export interface CampaignMembership {
  campaignId: number
  role: CampaignRole
}

export interface OwnedCampaign {
  id: number
  name: string
}

export interface AuthUser {
  id: number
  email: string
  name: string | null
  canCreateCampaign?: boolean
  campaignMemberships: CampaignMembership[]
  campaignsOwned: OwnedCampaign[]
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  sessionError: string | null
  roles: CampaignRole[]

  hasRole: (
    role: CampaignRole,
  ) => boolean

  hasCampaignRole: (
    campaignId: number,
    role: CampaignRole,
  ) => boolean

  isCampaignOwner: (
    campaignId: number,
  ) => boolean

  canManageAssets: (
    campaignId: number,
  ) => boolean

  canAdminCampaign: (
    campaignId: number,
  ) => boolean

  login: (
    email: string,
    password: string,
  ) => Promise<void>

  logout: () => Promise<void>

  refreshSession: () => Promise<void>
}

const AuthContext =
  createContext<
    AuthContextValue | undefined
  >(undefined)

function normalizeUser(
  data: AuthUser,
): AuthUser {
  return {
    id:
      data.id,

    email:
      data.email,

    name:
      data.name,

    canCreateCampaign: data.canCreateCampaign === true,
    campaignMemberships:
      data.campaignMemberships ??
      [],

    campaignsOwned:
      data.campaignsOwned ??
      [],
  }
}

export function AuthProvider({
  children,
}: {
  children: ReactNode
}) {
  const [
    user,
    setUser,
  ] =
    useState<AuthUser | null>(
      null,
    )

  const [
    loading,
    setLoading,
  ] =
    useState(true)

  const [sessionError, setSessionError] = useState<string | null>(null)

  const pendingRefresh = useRef<Promise<void> | null>(null)
  const epoch = useRef(0)
  const lastVerified = useRef(0)

  const loadCurrentUser = useCallback(async (deadline: number, nonce?: string) => {
    const data = await sessionJson<AuthUser>(
      "/auth/me", "Application session check", deadline,
      nonce ? { headers: { "X-BCA-WP-Nonce": nonce } } : {}, true,
    )
    if (!data) return null
    if (!Number.isInteger(data.id) || data.id <= 0 || typeof data.email !== "string" || !data.email.trim()) {
      throw new Error("Application session check returned an invalid account.")
    }
    return normalizeUser(data)
  }, [])

  const refreshSession = useCallback((): Promise<void> => {
    if (pendingRefresh.current) return pendingRefresh.current
    const attempt = ++epoch.current
    setLoading(true)
    setSessionError(null)
    // Keep an already verified workspace mounted on ordinary role refreshes.
    // Initial and invalidated sessions have no user, so protected pages cannot mount.
    const publish = (current: AuthUser | null, nonce: string | null) => {
      if (epoch.current !== attempt) return
      setVerifiedSessionNonce(current ? nonce : null)
      lastVerified.current = Date.now()
      setUser(current)
    }
    const run = (async () => {
      try {
        const deadline = Date.now() + SESSION_TIMEOUT_MS
        if (!WORDPRESS_SSO_ENABLED) {
          publish(await loadCurrentUser(deadline), null)
          return
        }
        // One browser request checks the active WordPress identity AND reuses
        // an already bound backend cookie when the server confirms it.
        const identity = await sessionJson<{ nonce?: string; email?: string; user?: AuthUser | null }>(
          "/auth/wordpress/bootstrap?reuse=1", "WordPress session check", deadline,
        )
        if (typeof identity?.nonce !== "string" || !identity.nonce ||
            typeof identity.email !== "string" || !identity.email) {
          throw new Error("Invalid WordPress session response")
        }
        if (epoch.current !== attempt) return
        if (identity.user != null) {
          const current = identity.user
          if (!Number.isInteger(current.id) || current.id <= 0 ||
              typeof current.email !== "string" || current.email.toLowerCase() !== identity.email.toLowerCase()) {
            throw new Error("WordPress account mismatch")
          }
          publish(normalizeUser(current), identity.nonce)
          return
        }
        // No valid bound app session (or an older compatible WP plugin):
        // obtain a new session, then load the authoritative permissions.
        const payload = await sessionJson<{ user?: AuthUser }>(
          "/auth/wordpress/session", "WordPress to application connection", deadline,
          { method: "POST", headers: { "X-BCA-WP-Nonce": identity.nonce } },
        )
        const expected = payload?.user
        if (!expected || !Number.isInteger(expected.id) || expected.id <= 0 ||
            typeof expected.email !== "string" || expected.email.toLowerCase() !== identity.email.toLowerCase()) {
          throw new Error("WordPress account mismatch")
        }
        if (epoch.current !== attempt) return
        const current = await loadCurrentUser(deadline, identity.nonce)
        if (!current || current.id !== expected.id || current.email.toLowerCase() !== identity.email.toLowerCase()) {
          throw new Error("Application account mismatch; reconnect through WordPress")
        }
        publish(current, identity.nonce)
      } catch (error) {
        if (epoch.current !== attempt) return
        setVerifiedSessionNonce(null)
        setUser(null)
        setSessionError(error instanceof Error ? error.message : "Could not connect the session")
      } finally {
        if (epoch.current === attempt) setLoading(false)
      }
    })()
    pendingRefresh.current = run
    void run.finally(() => { if (pendingRefresh.current === run) pendingRefresh.current = null })
    return run
  }, [loadCurrentUser])

  useEffect(() => {
    void refreshSession()
    function invalidate() {
      // Discard stale role/data views before reconnecting. Late results from
      // an earlier refresh cannot restore an old account.
      epoch.current++
      pendingRefresh.current = null
      setVerifiedSessionNonce(null)
      setUser(null)
      lastVerified.current = 0
      void refreshSession()
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted && WORDPRESS_SSO_ENABLED) invalidate()
    }
    function onVisibility() {
      // No SSO exchange or request on ordinary tab switching.
      // Revalidate only after a long gap to protect shared-browser accounts.
      if (document.visibilityState === "visible" && WORDPRESS_SSO_ENABLED &&
          lastVerified.current > 0 && Date.now() - lastVerified.current >= 300_000 &&
          !pendingRefresh.current) invalidate()
    }
    function onStorage(event: StorageEvent) {
      if (event.key === "bca:logout" && WORDPRESS_SSO_ENABLED) invalidate()
    }
    window.addEventListener("pageshow", onPageShow)
    window.addEventListener("storage", onStorage)
    window.addEventListener(SESSION_INVALIDATED, invalidate)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pageshow", onPageShow)
      window.removeEventListener("storage", onStorage)
      window.removeEventListener(SESSION_INVALIDATED, invalidate)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [refreshSession])

  const roles =
    useMemo(
      () => {
        const roleSet =
          new Set<CampaignRole>()

        user?.campaignMemberships.forEach(
          (
            membership,
          ) => {
            roleSet.add(
              membership.role,
            )
          },
        )

        if (
          user &&
          user.campaignsOwned.length >
            0
        ) {
          roleSet.add(
            "ADMIN",
          )
        }

        return Array.from(
          roleSet,
        )
      },
      [
        user,
      ],
    )

  const hasRole =
    useCallback(
      (
        role: CampaignRole,
      ) =>
        roles.includes(
          role,
        ),
      [
        roles,
      ],
    )

  const isCampaignOwner =
    useCallback(
      (
        campaignId: number,
      ) => {
        if (!user) {
          return false
        }

        return user.campaignsOwned.some(
          (
            campaign,
          ) =>
            campaign.id ===
            campaignId,
        )
      },
      [
        user,
      ],
    )

  const hasCampaignRole =
    useCallback(
      (
        campaignId: number,
        role: CampaignRole,
      ) => {
        if (!user) {
          return false
        }

        const membership =
          user.campaignMemberships.find(
            (
              item,
            ) =>
              item.campaignId ===
              campaignId,
          )

        if (
          membership?.role ===
          role
        ) {
          return true
        }

        const owner =
          user.campaignsOwned.some(
            (
              campaign,
            ) =>
              campaign.id ===
              campaignId,
          )

        if (!owner) {
          return false
        }

        return (
          role === "ADMIN"
        )
      },
      [
        user,
      ],
    )

  const canManageAssets =
    useCallback(
      (
        campaignId: number,
      ) =>
        hasCampaignRole(campaignId,"MAKER"),
      [hasCampaignRole],
    )

  const canAdminCampaign =
    useCallback(
      (
        campaignId: number,
      ) =>
        isCampaignOwner(
          campaignId,
        ) ||
        hasCampaignRole(
          campaignId,
          "ADMIN",
        ),
      [
        hasCampaignRole,
        isCampaignOwner,
      ],
    )

  const login =
    useCallback(
      async (
        email: string,
        password: string,
      ) => {
        if (WORDPRESS_SSO_ENABLED) throw new Error('Sign in through WordPress.')
        const response =
          await fetch(
            `${API_URL}/auth/login`,
            {
              method:
                "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              credentials:
                "include",

              body:
                JSON.stringify({
                  email,
                  password,
                }),
            },
          )

        if (!response.ok) {
          const data =
            await response
              .json()
              .catch(
                () => null,
              )

          throw new Error(
            data?.message ??
              "Invalid email or password",
          )
        }

        await refreshSession()
      },
      [
        refreshSession,
      ],
    )

  const logout =
    useCallback(
      async () => {
        epoch.current++
        pendingRefresh.current = null
        setLoading(false)
        if (
          WORDPRESS_SSO_ENABLED
        ) {
          try {
            const response =
              await fetch(
                `${API_URL}/auth/wordpress/logout`,
                {
                  method:
                    "POST",

                  headers: wordpressAuthHeaders(),

                  credentials:
                    "include",
                },
              )

            const data =
              await response
                .json()
                .catch(
                  () => null,
                )

            if (
              !response.ok
            ) {
              throw new Error(
                data?.message ??
                  "Could not sign out",
              )
            }

            setVerifiedSessionNonce(null)
            setUser(null)
            try { localStorage.setItem("bca:logout", String(Date.now())) } catch { /* storage is optional */ }

            if (
              data?.loginUrl
            ) {
              window.location.assign(
                data.loginUrl,
              )

              return
            }

            window.location.assign(
              "/wp-login.php",
            )

            return
          } catch (error) {
            console.error(
              "Failed to sign out from WordPress:",
              error,
            )

            setVerifiedSessionNonce(null)
            setUser(null)

            throw error
          }
        }

        try {
          await fetch(
            `${API_URL}/auth/logout`,
            {
              method:
                "POST",

              credentials:
                "include",
            },
          )
        } finally {
          setVerifiedSessionNonce(null)
          setUser(null)
        }
      },
      [],
    )

  const value =
    useMemo(
      () => ({
        user,
        loading,
        sessionError,
        roles,
        hasRole,
        hasCampaignRole,
        isCampaignOwner,
        canManageAssets,
        canAdminCampaign,
        login,
        logout,
        refreshSession,
      }),
      [
        user,
        loading,
        sessionError,
        roles,
        hasRole,
        hasCampaignRole,
        isCampaignOwner,
        canManageAssets,
        canAdminCampaign,
        login,
        logout,
        refreshSession,
      ],
    )

  return (
    <AuthContext.Provider
      value={value}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context =
    useContext(
      AuthContext,
    )

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider.",
    )
  }

  return context
}