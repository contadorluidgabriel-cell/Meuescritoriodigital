// Tab-scoped session: refresh survives reload but does not promise persistence across app termination.
const key='portal-lg-session-v15';
export function sessionRecord(raw,now=Date.now()){if(!raw||typeof raw.access_token!=='string'||!raw.access_token||typeof raw.refresh_token!=='string'||!raw.refresh_token)return null;const expires=Number(raw.expires_at)||now/1000+Number(raw.expires_in);if(!Number.isFinite(expires)||expires<=0)return null;return {access_token:raw.access_token,refresh_token:raw.refresh_token,expires_at:expires}}
export function needsRefresh(s,now=Date.now()){return !s||s.expires_at*1000-now<=90000}
export function loadSession(storage){try{return sessionRecord(JSON.parse(storage.getItem(key)||'null'))}catch{return null}}
export function saveSession(storage,s){try{if(s)storage.setItem(key,JSON.stringify(s));else storage.removeItem(key)}catch{}}
