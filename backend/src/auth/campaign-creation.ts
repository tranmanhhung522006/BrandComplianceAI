/** The single System Owner. Campaign membership never grants this capability. */
export const SYSTEM_OWNER_EMAIL = 'tranmanhhung522006@gmail.com';

export function canCreateCampaign(email: string): boolean {
  return email.trim().toLowerCase() === SYSTEM_OWNER_EMAIL;
}

/** Only the authenticated System Owner inherits all workflow roles in campaigns they own. */
export function hasOwnerWorkflowAccess(email: string | undefined, userId: number, ownerId: number): boolean {
  return typeof email === 'string' && canCreateCampaign(email) && userId === ownerId;
}
