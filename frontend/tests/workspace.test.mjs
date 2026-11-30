import assert from 'node:assert/strict'
import {hiddenCampaignKey,readHiddenCampaigns,toggleCampaignVisibility} from '../src/lib/campaign-visibility.ts'
assert.notEqual(hiddenCampaignKey(1),hiddenCampaignKey(2))
assert.deepEqual(readHiddenCampaigns('[1,1,-1,"2",3]'),[1,3])
assert.deepEqual(readHiddenCampaigns('invalid'),[])
assert.deepEqual(toggleCampaignVisibility([1],2),[1,2])
assert.deepEqual(toggleCampaignVisibility([1,2],1),[2])
assert.deepEqual(toggleCampaignVisibility([1],-1),[1])
console.log('Campaign visibility tests passed')
