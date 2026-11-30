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

let sessionNonce: string | null = null

function wordpressAuthHeaders(): HeadersInit {
  const nonce = sessionNonce ?? getWordPressAuthNonce()
  return nonce
    ? { "X-BCA-WP-Nonce": nonce }
    : {}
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
  const loadCurrentUser =
    useCallback(
      async () => {
        const response =
          await fetch(
            `${API_URL}/auth/me`,
            {
              credentials:
                "include",
              cache: "no-store",
            },
          )

        if (
          response.status ===
          401
        ) {
          return null
        }

        if (!response.ok) {
          throw new Error(
            "Could not load session",
          )
        }

        const data =
          (await response.json()) as AuthUser

        return normalizeUser(
          data,
        )
      },
      [],
    )

  const refreshSession = useCallback((): Promise<void> => {
    if (pendingRefresh.current) return pendingRefresh.current
    setLoading(true)
    setUser(null)
    setSessionError(null)
    const run = (async () => {
      try {
        if (!WORDPRESS_SSO_ENABLED) {
          setUser(await loadCurrentUser())
          return
        }
        // Always establish the current WordPress identity BEFORE trusting a backend cookie.
        sessionNonce = null
        const bootstrap = await fetch(`${API_URL}/auth/wordpress/bootstrap`, {
          credentials: "include", cache: "no-store",
        })
        if (!bootstrap.ok) throw new Error("WordPress session unavailable (" + bootstrap.status + ")")
        const identity = await bootstrap.json() as { nonce?: string; email?: string }
        if (!identity.nonce || !identity.email) throw new Error("Invalid WordPress session response")
        sessionNonce = identity.nonce
        const response = await fetch(`${API_URL}/auth/wordpress/session`, {
          method: "POST", credentials: "include", cache: "no-store", headers: wordpressAuthHeaders(),
        })
        if (!response.ok) throw new Error("Could not connect WordPress session (" + response.status + ")")
        const payload = await response.json() as { user?: AuthUser }
        const expected = payload.user
        if (!expected || !Number.isInteger(expected.id) || expected.email?.toLowerCase() !== identity.email.toLowerCase()) {
          throw new Error("WordPress account mismatch")
        }
        const current = await loadCurrentUser()
        if (!current || current.id !== expected.id || current.email?.toLowerCase() !== identity.email.toLowerCase()) {
          throw new Error("Application account mismatch; reconnect through WordPress")
        }
        setUser(current)
      } catch (error) {
        sessionNonce = null
        setUser(null)
        setSessionError(error instanceof Error ? error.message : "Could not connect the session")
      } finally {
        setLoading(false)
      }
    })()
    pendingRefresh.current = run
    void run.finally(() => { if (pendingRefresh.current === run) pendingRefresh.current = null })
    return run
  }, [loadCurrentUser])

  useEffect(() => {
    void refreshSession()
    // A tab restored from the browser back/forward cache must not display the previous account.
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted && WORDPRESS_SSO_ENABLED) void refreshSession()
    }
    function onVisibility() {
      if (document.visibilityState === "visible" && WORDPRESS_SSO_ENABLED) void refreshSession()
    }
    window.addEventListener("pageshow", onPageShow)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pageshow", onPageShow)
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
            "MAKER",
          )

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
          role === "MAKER" ||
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
        isCampaignOwner(
          campaignId,
        ) ||
        hasCampaignRole(
          campaignId,
          "MAKER",
        ),
      [
        hasCampaignRole,
        isCampaignOwner,
      ],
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

            sessionNonce = null
            setUser(null)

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

            setUser(
              null,
            )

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
          setUser(
            null,
          )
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