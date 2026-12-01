import {describe,it,expect} from 'vitest';
import {canCreateCampaign} from './campaign-creation.js';
describe('campaign creation authority',()=>{
 it('denies all unlisted accounts',()=>{expect(canCreateCampaign('admin@example.com','')).toBe(false);expect(canCreateCampaign('new@example.com','other@example.com')).toBe(false);expect(canCreateCampaign('',' , ')).toBe(false)});
 it('allows explicitly listed accounts case insensitively',()=>{expect(canCreateCampaign('ADMIN@example.com',' other@example.com, admin@example.com ')).toBe(true);expect(canCreateCampaign('admin@example.com.attacker.invalid','admin@example.com')).toBe(false)});
});
