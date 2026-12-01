# Final campaign permissions
- CAMPAIGN_ADMIN_EMAILS is an explicit system creation allowlist, independent of campaign role. Configure intended creators in Railway before rollout. Empty denies all creation.
- New accounts have no role or membership until assigned. Creator becomes Owner with ADMIN membership.
- Only Owner appoints, changes or removes ADMIN members and archives/restores campaign. Admin manages ordinary members, campaign details, compliance and approved releases.
- No schema, AI, workflow or unified dashboard changes.
- Verify creation allowlist, existing access and full release flow before production rollout.
