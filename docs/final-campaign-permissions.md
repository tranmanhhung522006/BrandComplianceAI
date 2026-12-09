# Final campaign permissions
- A single System Owner is configured in backend/src/auth/campaign-creation.ts. Only that authenticated account can create campaigns, even without existing membership. The legacy CAMPAIGN_ADMIN_EMAILS allowlist is no longer used.
- New accounts have no role or membership until assigned. The System Owner becomes the campaign Owner with ADMIN membership for newly created campaigns.
- Existing campaign ownership and membership are preserved. Only the campaign Owner appoints, changes or removes ADMIN members and archives/restores the campaign. Admin manages ordinary members, campaign details, compliance and approved releases.
- The System Owner UI identifies the Owner workspace and exposes New campaign before any campaign exists.
- No schema, AI or workflow changes. Verify the authenticated Owner and non-Owner creation authorization before production rollout.
