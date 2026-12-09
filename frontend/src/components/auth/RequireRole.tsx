import {
  Navigate,
  Outlet,
} from "react-router-dom"

import {
  type CampaignRole,
  useAuth,
} from "@/context/AuthContext"

export function RequireRole({
  allowed,
}: {
  allowed: CampaignRole[]
}) {
  const {
    user,
    hasRole,
  } =
    useAuth()

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
      />
    )
  }

  const allowedUser =
    allowed.some(
      (role) =>
        hasRole(
          role,
        ),
    )

  if (!allowedUser) {
    return (
      <Navigate
        to="/"
        replace
      />
    )
  }

  return <Outlet />
}