/** The single System Owner. Campaign membership never grants this capability. */
export const SYSTEM_OWNER_EMAIL = 'tranmanhhung522006@gmail.com';

export function canCreateCampaign(email: string): boolean {
  return email.trim().toLowerCase() === SYSTEM_OWNER_EMAIL;
}
