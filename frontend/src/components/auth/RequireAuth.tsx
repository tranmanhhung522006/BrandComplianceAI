import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom"
import { SessionWorkspace } from "@/components/auth/SessionWorkspace"

import {
  useAuth,
} from "@/context/AuthContext"

export function RequireAuth() {
  const {
    user,
    loading,
  } =
    useAuth()

  const location =
    useLocation()

  if (user) return <Outlet />
  if (loading) return <SessionWorkspace />

  return (
      <Navigate
        to="/login"
        replace
        state={{
          from:
            location.pathname + location.search + location.hash,
        }}
      />
    )
}