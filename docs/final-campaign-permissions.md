# Final campaign permissions
- A single System Owner is configured in backend/src/auth/campaign-creation.ts. Only that authenticated account can create campaigns, even without existing membership. The legacy CAMPAIGN_ADMIN_EMAILS allowlist is no longer used.
- New accounts have no role or membership until assigned. The System Owner becomes the campaign Owner with ADMIN membership for newly created campaigns.
- Existing campaign ownership and membership are preserved. Only the campaign Owner appoints, changes or removes ADMIN members and archives/restores the campaign. Admin manages ordinary members, campaign details, compliance and approved releases.
- The System Owner UI identifies the Owner workspace and exposes New campaign before any campaign exists.
- No schema, AI or workflow changes. Verify the authenticated Owner and non-Owner creation authorization before production rollout.

## System Owner workspace
- Owner-only endpoints: GET /owner/overview, /owner/users and /owner/campaigns; all enforce authenticated System Owner identity before querying the database.
- Overview uses recorded application totals (including historical versions). Directory shows synchronized application accounts, roles and counts, not credentials or unsynchronized WordPress users. WordPress administration remains governed by WordPress.
- Portfolio provides read-only metadata across campaigns, including legacy campaigns; existing membership and campaign ownership still determine whether details/team management can be opened. No ownership transfer, user creation, or role override is introduced.
- Search and pagination run on the backend. No database migration is required.
