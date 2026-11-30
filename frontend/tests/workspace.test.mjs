import assert from "node:assert/strict"
import {chooseWorkspace,workspaceForPath} from "../src/lib/workspace.ts"
assert.equal(chooseWorkspace(["MAKER","ADMIN"],null,null),"MAKER")
assert.equal(chooseWorkspace(["MAKER","ADMIN"],"MAKER",null),"MAKER")
assert.equal(chooseWorkspace(["MAKER","ADMIN"],"ADMIN",null),"ADMIN")
assert.equal(chooseWorkspace(["MAKER"],"ADMIN",null),"MAKER")
assert.equal(chooseWorkspace(["CHECKER"],"ADMIN","ADMIN"),"CHECKER")
assert.equal(chooseWorkspace(["CHECKER","ADMIN"],"CHECKER",workspaceForPath("/admin/releases")),"ADMIN")
assert.equal(chooseWorkspace([],null,null),null)
console.log("Workspace tests passed")
