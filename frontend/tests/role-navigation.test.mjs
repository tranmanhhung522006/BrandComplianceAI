import assert from "node:assert/strict"
import { roleNavigation } from "../src/lib/role-navigation.ts"
const names=(owner,roles)=>roleNavigation(owner,roles).map(x=>x.name)
assert.deepEqual(names(true,[]),["Overview","Campaigns","User Directory"])
assert.deepEqual(names(true,["MAKER","CHECKER","ADMIN"]),names(true,[]))
assert.deepEqual(names(false,[]),["Overview","Campaigns"])
assert.deepEqual(names(false,["MAKER"]),["Overview","Campaigns","My Assets","Upload Artwork"])
assert.deepEqual(names(false,["CHECKER"]),["Overview","Campaigns","Reviews"])
assert.deepEqual(names(false,["ADMIN"]),["Overview","Campaigns","Assets","Release Queue","Compliance","Audit & Governance"])
const mixed=roleNavigation(false,["MAKER","CHECKER","ADMIN"])
assert.equal(new Set(mixed.map(x=>x.path)).size,mixed.length)
assert.ok(mixed.every(x=>!["/enterprise","/admin/evaluation","/owner/campaigns"].includes(x.path)))
assert.equal(roleNavigation(true,[])[0].end,true)
console.log("Compact navigation checks passed")
