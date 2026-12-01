/** System-level capability, independent of campaign membership. */
export function canCreateCampaign(email: string, allowlist = process.env.CAMPAIGN_ADMIN_EMAILS ?? ''): boolean {
  return allowlist.split(',').map(value => value.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}
