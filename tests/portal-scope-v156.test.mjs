import test from 'node:test'
import assert from 'node:assert/strict'
import {isPortalOwner,PORTAL_WORKSPACE_ID} from '../src/lib/portalScope.js'
const access={workspace:{id:PORTAL_WORKSPACE_ID,owner_user_id:'owner'},membership:{user_id:'owner',role:'admin',status:'active'}}
test('only the active principal-office owner sees the portal',()=>{assert.equal(isPortalOwner(access),true);assert.equal(isPortalOwner({...access,workspace:{...access.workspace,id:'another-office'}}),false);assert.equal(isPortalOwner({...access,membership:{...access.membership,user_id:'other'}}),false);assert.equal(isPortalOwner({...access,membership:{...access.membership,status:'inactive'}}),false);assert.equal(isPortalOwner({...access,membership:{...access.membership,role:'collaborator'}}),false);assert.equal(isPortalOwner(undefined),false)})
