import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" };
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const publishableKey = publishableKeys.default || Deno.env.get("SUPABASE_ANON_KEY") || "";
const secretKey = secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID") ?? "";
const googleClientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "";
const encryptionSecret = Deno.env.get("GOOGLE_TOKEN_ENCRYPTION_KEY") ?? "";
const appUrl = (Deno.env.get("APP_URL") || "https://meu-escritorio-digital.vercel.app").replace(/\/$/, "");
const functionUrl = `${supabaseUrl}/functions/v1/google-tasks`;
const configured = Boolean(googleClientId && googleClientSecret && encryptionSecret);
const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}
function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
async function encryptionKey() {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(encryptionSecret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encryptTokens(tokens: Record<string, unknown>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), encoder.encode(JSON.stringify(tokens)));
  return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(encrypted))}`;
}
async function decryptTokens(ciphertext: string) {
  const [ivValue, encryptedValue] = ciphertext.split(".");
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(ivValue) }, await encryptionKey(), base64ToBytes(encryptedValue));
  return JSON.parse(decoder.decode(decrypted));
}
async function authenticatedUser(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const client = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getUser(token);
  if (error) return null;
  return !data.user || data.user.is_anonymous === true || data.user.app_metadata?.portal_only === true ? null : data.user;
}
async function googleRequest(path: string, accessToken: string, init: RequestInit = {}) {
  const response = await fetch(`https://tasks.googleapis.com/tasks/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(data?.error?.message || "Falha na comunicação com o Google Tasks.");
  return data;
}
async function saveConnection(userId: string, tokens: Record<string, unknown>, tasklistId?: string | null) {
  const tokenCiphertext = await encryptTokens(tokens);
  const row: Record<string, unknown> = { user_id: userId, token_ciphertext: tokenCiphertext, updated_at: new Date().toISOString() };
  if (tasklistId !== undefined) row.tasklist_id = tasklistId;
  const { error } = await admin.from("google_task_connections").upsert(row, { onConflict: "user_id" });
  if (error) throw error;
}
async function validAccessToken(connection: any) {
  let tokens = await decryptTokens(connection.token_ciphertext);
  const expiresAt = Number(tokens.expires_at || 0);
  if (tokens.access_token && expiresAt > Date.now() + 60_000) return { tokens, accessToken: tokens.access_token as string };
  if (!tokens.refresh_token) throw new Error("A conexão com o Google expirou. Conecte novamente.");
  const body = new URLSearchParams({ client_id: googleClientId, client_secret: googleClientSecret, refresh_token: String(tokens.refresh_token), grant_type: "refresh_token" });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const refreshed = await response.json();
  if (!response.ok) throw new Error(refreshed.error_description || "Não foi possível renovar o acesso ao Google.");
  tokens = { ...tokens, ...refreshed, expires_at: Date.now() + Number(refreshed.expires_in || 3600) * 1000 };
  await saveConnection(connection.user_id, tokens, connection.tasklist_id);
  return { tokens, accessToken: tokens.access_token as string };
}
async function ensureTaskList(connection: any, accessToken: string) {
  if (connection.tasklist_id) return connection.tasklist_id as string;
  const lists = await googleRequest("/users/@me/lists?maxResults=100", accessToken);
  let list = (lists.items || []).find((item: any) => item.title === "Meu Escritório Digital");
  if (!list) list = await googleRequest("/users/@me/lists", accessToken, { method: "POST", body: JSON.stringify({ title: "Meu Escritório Digital" }) });
  const { error } = await admin.from("google_task_connections").update({ tasklist_id: list.id, updated_at: new Date().toISOString() }).eq("user_id", connection.user_id);
  if (error) throw error;
  return list.id as string;
}
async function listGoogleTasks(tasklistId: string, accessToken: string) {
  const items: any[] = [];
  let pageToken = "";
  do {
    const query = new URLSearchParams({ maxResults: "100", showCompleted: "true", showHidden: "true", showDeleted: "false" });
    if (pageToken) query.set("pageToken", pageToken);
    const data = await googleRequest(`/lists/${encodeURIComponent(tasklistId)}/tasks?${query}`, accessToken);
    items.push(...(data.items || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return items;
}
function officeToGoogle(task: any) {
  const completed = task.status === "Concluída";
  return {
    title: String(task.titulo || "Tarefa sem título"),
    notes: String(task.descricao || ""),
    due: task.prazo ? `${task.prazo}T00:00:00.000Z` : null,
    status: completed ? "completed" : "needsAction",
    completed: completed ? new Date().toISOString() : null,
  };
}
function googleToOffice(task: any, existing?: any) {
  return {
    id: existing?.id || `gt_${task.id}`,
    titulo: task.title || "Tarefa sem título",
    descricao: task.notes || "",
    clientId: existing?.clientId || "",
    departamento: existing?.departamento || "",
    responsavel: existing?.responsavel || "",
    prazo: task.due ? String(task.due).slice(0, 10) : "",
    prioridade: existing?.prioridade || "Normal",
    status: task.status === "completed" ? "Concluída" : (existing?.status === "Em andamento" ? "Em andamento" : "Pendente"),
    recorrencia: existing?.recorrencia || "",
    updatedAt: task.updated || new Date().toISOString(),
  };
}
async function upsertMapping(userId: string, officeTask: any, googleTask: any) {
  const { error } = await admin.from("google_task_mappings").upsert({
    user_id: userId,
    office_task_id: officeTask.id,
    google_task_id: googleTask.id,
    office_updated_at: officeTask.updatedAt || new Date().toISOString(),
    google_updated_at: googleTask.updated || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,office_task_id" });
  if (error) throw error;
}
async function synchronize(userId: string, incomingTasks: any[]) {
  const { data: connection, error: connectionError } = await admin.from("google_task_connections").select("*").eq("user_id", userId).maybeSingle();
  if (connectionError) throw connectionError;
  if (!connection) throw new Error("Conecte sua conta Google antes de sincronizar.");
  const { accessToken } = await validAccessToken(connection);
  const tasklistId = await ensureTaskList(connection, accessToken);
  const googleTasks = await listGoogleTasks(tasklistId, accessToken);
  const googleById = new Map(googleTasks.map((task) => [task.id, task]));
  const { data: mappings, error: mappingError } = await admin.from("google_task_mappings").select("*").eq("user_id", userId);
  if (mappingError) throw mappingError;
  const mappingByOffice = new Map((mappings || []).map((mapping) => [mapping.office_task_id, mapping]));
  const mappedGoogleIds = new Set((mappings || []).map((mapping) => mapping.google_task_id));
  const tasks = Array.isArray(incomingTasks) ? structuredClone(incomingTasks) : [];
  let changed = 0;

  for (let index = 0; index < tasks.length; index++) {
    let officeTask = tasks[index];
    const mapping: any = mappingByOffice.get(officeTask.id);
    if (!mapping) {
      const created = await googleRequest(`/lists/${encodeURIComponent(tasklistId)}/tasks`, accessToken, { method: "POST", body: JSON.stringify(officeToGoogle(officeTask)) });
      await upsertMapping(userId, officeTask, created);
      mappedGoogleIds.add(created.id);
      changed++;
      continue;
    }
    let googleTask: any = googleById.get(mapping.google_task_id);
    if (!googleTask) {
      googleTask = await googleRequest(`/lists/${encodeURIComponent(tasklistId)}/tasks`, accessToken, { method: "POST", body: JSON.stringify(officeToGoogle(officeTask)) });
      await admin.from("google_task_mappings").delete().eq("user_id", userId).eq("office_task_id", officeTask.id);
      await upsertMapping(userId, officeTask, googleTask);
      mappedGoogleIds.add(googleTask.id);
      changed++;
      continue;
    }
    const officeChanged = new Date(officeTask.updatedAt || 0).getTime() > new Date(mapping.office_updated_at || 0).getTime() + 999;
    const googleChanged = new Date(googleTask.updated || 0).getTime() > new Date(mapping.google_updated_at || 0).getTime() + 999;
    if (googleChanged && (!officeChanged || new Date(googleTask.updated).getTime() >= new Date(officeTask.updatedAt || 0).getTime())) {
      officeTask = googleToOffice(googleTask, officeTask);
      tasks[index] = officeTask;
      await upsertMapping(userId, officeTask, googleTask);
      changed++;
    } else if (officeChanged) {
      googleTask = await googleRequest(`/lists/${encodeURIComponent(tasklistId)}/tasks/${encodeURIComponent(googleTask.id)}`, accessToken, { method: "PATCH", body: JSON.stringify(officeToGoogle(officeTask)) });
      await upsertMapping(userId, officeTask, googleTask);
      changed++;
    }
  }

  for (const googleTask of googleTasks) {
    if (mappedGoogleIds.has(googleTask.id)) continue;
    const officeTask = googleToOffice(googleTask);
    tasks.push(officeTask);
    await upsertMapping(userId, officeTask, googleTask);
    changed++;
  }
  return { tasks, changed, syncedAt: new Date().toISOString() };
}
function callbackPage(ok: boolean, message: string) {
  const safeMessage = message.replace(/[<>&"']/g, "");
  const heading = ok ? "Google conectado" : "N&atilde;o foi poss&iacute;vel conectar";
  const encodedMessage = safeMessage.replace(/[^\x00-\x7F]/g, (character) => `&#${character.codePointAt(0)};`);
  return new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google Tasks</title><style>body{font:16px system-ui;background:#f4f7fb;color:#16233d;display:grid;place-items:center;min-height:100vh;margin:0}.card{background:#fff;border:1px solid #e3eaf3;border-radius:18px;padding:28px;max-width:420px;text-align:center;box-shadow:0 20px 60px #10265018}h1{font-size:22px}</style></head><body><div class="card"><h1>${heading}</h1><p>${encodedMessage}</p><p>Esta janela pode ser fechada.</p></div><script>if(window.opener){window.opener.postMessage({type:"${ok ? "google-tasks-connected" : "google-tasks-error"}"},"${appUrl}");setTimeout(()=>window.close(),900)}</script></body></html>`, { status: ok ? 200 : 400, headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    if (req.method === "GET" && (url.searchParams.has("code") || url.searchParams.has("error"))) {
      if (!configured) return callbackPage(false, "A integração ainda não foi configurada pelo administrador.");
      const state = url.searchParams.get("state") || "";
      const { data: stateRow } = await admin.from("google_oauth_states").select("*").eq("state", state).maybeSingle();
      await admin.from("google_oauth_states").delete().eq("state", state);
      if (!stateRow || new Date(stateRow.expires_at).getTime() < Date.now()) return callbackPage(false, "A autorização expirou. Tente conectar novamente.");
      const {data:stateUser,error:stateError}=await admin.auth.admin.getUserById(stateRow.user_id);
      if(stateError||!stateUser?.user||stateUser.user.is_anonymous===true||stateUser.user.app_metadata?.portal_only===true)return callbackPage(false,"Acesso não autorizado.");
      if (url.searchParams.get("error")) return callbackPage(false, "A autorização do Google foi cancelada.");
      const body = new URLSearchParams({ code: url.searchParams.get("code") || "", client_id: googleClientId, client_secret: googleClientSecret, redirect_uri: functionUrl, grant_type: "authorization_code" });
      const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
      const tokens = await response.json();
      if (!response.ok || !tokens.refresh_token) return callbackPage(false, tokens.error_description || "O Google não forneceu acesso permanente. Tente novamente.");
      tokens.expires_at = Date.now() + Number(tokens.expires_in || 3600) * 1000;
      await saveConnection(stateRow.user_id, tokens, null);
      return callbackPage(true, "Sua lista Meu Escritório Digital está pronta para sincronizar.");
    }

    if (req.method !== "POST") return reply({ message: "Método não permitido." }, 405);
    const user = await authenticatedUser(req);
    if (!user) return reply({ message: "Sessão inválida. Entre novamente." }, 401);
    const input = await req.json().catch(() => ({}));
    const action = input.action || "status";
    const { data: connection } = await admin.from("google_task_connections").select("user_id,tasklist_id,connected_at").eq("user_id", user.id).maybeSingle();
    if (action === "status") return reply({ configured, connected: Boolean(connection), connectedAt: connection?.connected_at || null });
    if (!configured) return reply({ message: "As credenciais do Google ainda não foram configuradas no Supabase." }, 503);
    if (action === "auth-url") {
      const state = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
      const { error } = await admin.from("google_oauth_states").insert({ state, user_id: user.id, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
      if (error) throw error;
      const params = new URLSearchParams({ client_id: googleClientId, redirect_uri: functionUrl, response_type: "code", scope: "https://www.googleapis.com/auth/tasks", access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
      return reply({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
    }
    if (action === "disconnect") {
      await admin.from("google_task_mappings").delete().eq("user_id", user.id);
      await admin.from("google_task_connections").delete().eq("user_id", user.id);
      return reply({ disconnected: true });
    }
    if (action === "sync") return reply(await synchronize(user.id, input.tasks));
    return reply({ message: "Ação desconhecida." }, 400);
  } catch (error) {
    console.error("[google-tasks]", error);
    return reply({ message: error instanceof Error ? error.message : "Falha inesperada na integração." }, 500);
  }
});

