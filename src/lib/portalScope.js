// UX guard only. Server authorization is enforced independently in med_portal_draft.
export const PORTAL_WORKSPACE_ID='119182a3-b58f-4088-ae9e-27e4fa1b1022'
export function isPortalOwner(access){
 return Boolean(access?.workspace?.id===PORTAL_WORKSPACE_ID&&access?.workspace?.owner_user_id&&access.workspace.owner_user_id===access?.membership?.user_id&&access?.membership?.role==='admin'&&access?.membership?.status==='active')
}
