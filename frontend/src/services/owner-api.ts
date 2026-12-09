import { authenticatedFetch } from "@/services/session-client"

const base = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "")
export type OwnerOverview = {
  users: number; activeCampaigns: number; archivedCampaigns: number; assets: number;
  versions: number; reviews: number; releases: number; policies: number;
  statuses: { status: string; count: number }[];
  memberships: { role: string; count: number }[];
}
export type DirectoryUser = {
  id: number; name: string | null; email: string; createdAt: string;
  isSystemOwner: boolean; membershipCount: number; ownedCount: number; roles: string[];
}
export type PortfolioCampaign = {
  id: number; name: string; deadline: string | null; archivedAt: string | null; createdAt: string;
  owner: { id: number; name: string | null; email: string };
  members: number; assets: number; policyDocuments: number; canOpen: boolean; canManage: boolean;
}
export type OwnerPage<T> = { page: number; pageSize: number; total: number; items: T[] }
async function request<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await authenticatedFetch(base + "/owner/" + path, { credentials: "include", cache: "no-store", signal })
  if (!res.ok) throw new Error(res.status === 403 ? "System Owner access required." : "Unable to load data (HTTP " + res.status + "). Please retry.")
  return res.json() as Promise<T>
}
function query(page: number, q: string, status?: string) {
  const params = new URLSearchParams({ page: String(page), q })
  if (status) params.set("status", status)
  return "?" + params.toString()
}
export const ownerApi = {
  overview: (signal: AbortSignal) => request<OwnerOverview>("overview", signal),
  users: (page: number, q: string, signal: AbortSignal) => request<OwnerPage<DirectoryUser>>("users" + query(page, q), signal),
  campaigns: (page: number, q: string, status: string, signal: AbortSignal) => request<OwnerPage<PortfolioCampaign>>("campaigns" + query(page, q, status), signal),
}
