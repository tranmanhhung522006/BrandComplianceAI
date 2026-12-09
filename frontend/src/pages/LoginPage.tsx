import {
  type FormEvent,
  useState,
} from "react"

import {
  ShieldCheck,
} from "lucide-react"

import {
  Navigate,
  useLocation,
} from "react-router-dom"

import {
  Button,
} from "@/components/ui/button"

import {
  Card,
  CardContent,
} from "@/components/ui/card"

import {
  useAuth, WORDPRESS_SSO_ENABLED, wordpressLoginUrl,
} from "@/context/AuthContext"

export function LoginPage() {
  const location =
    useLocation()

  const {
    user,
    loading,
    login, refreshSession, sessionError,
  } =
    useAuth()

  const [email, setEmail] =
    useState("")

  const [
    password,
    setPassword,
  ] =
    useState("")

  const [error, setError] =
    useState<string | null>(
      null,
    )

  const [
    submitting,
    setSubmitting,
  ] =
    useState(false)

  const state =
    location.state as
      | {
          from?: string
        }
      | null

  const destination =
    state?.from ?? "/"

  async function handleSubmit(
    event: FormEvent,
  ) {
    event.preventDefault()

    setError(null)
    setSubmitting(true)

    try {
      await login(
        email,
        password,
      )
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Login failed",
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">
          Checking session...
        </p>
      </main>
    )
  }

  if (user) {
    return (
      <Navigate
        to={destination}
        replace
      />
    )
  }

  if (WORDPRESS_SSO_ENABLED) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <Card className="w-full max-w-md border-slate-200 shadow-sm">
          <CardContent className="space-y-4 p-7">
            <div className="flex size-12 items-center justify-center rounded-xl bg-blue-600"><ShieldCheck className="size-6 text-white" /></div>
            <h1 className="text-2xl font-semibold tracking-tight">Reconnect your session</h1>
            <p className="text-sm leading-6 text-slate-600">Brand Compliance uses your WordPress account. No separate password is required.</p>
            {sessionError && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{sessionError} Try reconnecting or sign in again.</p>}
            <Button className="w-full" onClick={() => void refreshSession()}>Retry connection</Button>
            <a className="block rounded-lg border border-slate-200 px-4 py-2 text-center text-sm font-medium text-blue-700 hover:bg-blue-50" href={wordpressLoginUrl()}>Return to WordPress sign-in</a>
          </CardContent>
        </Card>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <Card className="w-full max-w-md shadow-sm">
        <CardContent className="p-7">
          <div className="flex size-12 items-center justify-center rounded-xl bg-blue-600">
            <ShieldCheck className="size-6 text-white" />
          </div>

          <p className="mt-5 text-sm font-medium text-blue-600">
            Brand Compliance AI
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            Sign in
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Use your Brand Compliance
            account.
          </p>

          <form
            className="mt-7 space-y-5"
            onSubmit={
              handleSubmit
            }
          >
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium"
              >
                Email
              </label>

              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(
                    event.target.value,
                  )
                }
                required
                autoComplete="email"
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value,
                  )
                }
                required
                autoComplete="current-password"
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            {(error || sessionError) && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error || sessionError}
              </div>
            )}

            <Button
              type="submit"
              disabled={
                submitting
              }
              className="w-full"
            >
              {submitting
                ? "Signing in..."
                : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}