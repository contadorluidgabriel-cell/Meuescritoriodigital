import { useCallback, useEffect, useRef, useState } from 'react'
import { getLocalUpdatedAt, loadOffice, payloadToOffice, saveOffice,clearOfficeMirrors } from '../lib/storage.js'
import { buildOfficePatch, hasOfficePatch, isAdminAccess, loadWorkspace, preferredWorkspaceId, saveWorkspace } from '../lib/workspaceSync.js'
import { reconcileRecurringTaskCalendar } from '../lib/taskRecurrence.js'
import {assertTenant,isAccessDenied,sameScope,tenantScope} from '../lib/tenantSecurity.js'

const timeValue = value => {
  const parsed = Date.parse(value || '')
  return Number.isFinite(parsed) ? parsed : 0
}

const storageScope = tenantScope
const SYNC_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000]

export function useOfficeData(session) {
  const [office, setOfficeState] = useState(()=>payloadToOffice({}))
  const [ready, setReady] = useState(false)
  const [sync, setSync] = useState('Aguardando acesso')
  const [access, setAccess] = useState({ workspace: null, membership: null, workspaces: [] })
  const [workspaceRequest, setWorkspaceRequest] = useState('')
  const [blocked,setBlocked]=useState('')
  const [syncRetryTick, setSyncRetryTick] = useState(0)
  const hydratedKey = useRef('')
  const cloudWriteAllowed = useRef(false)
  const dirtyVersion = useRef(0)
  const syncedVersion = useRef(0)
  const writeChain = useRef(Promise.resolve())
  const baseOffice = useRef(payloadToOffice({}))
  const accessRef = useRef(access)
  const workspaceIdRef = useRef('')
  const storageScopeRef = useRef('')
  const retryTimer = useRef(null)
  const retryAttempt = useRef(0)
  const generation=useRef(0)
  const activeScope=useRef(null)
  const currentUser=useRef('')
  currentUser.current=String(session?.user?.id||'')
  const valid=scope=>sameScope(scope,activeScope.current)&&currentUser.current===scope.userId
  function lock(message){generation.current++;activeScope.current=null;cloudWriteAllowed.current=false;workspaceIdRef.current='';storageScopeRef.current='';hydratedKey.current='';setOfficeState(payloadToOffice({}));baseOffice.current=payloadToOffice({});setAccess({workspace:null,membership:null,workspaces:[]});setReady(false);setBlocked(message);setSync(message);clearOfficeMirrors()}

  const clearSyncRetry = useCallback(() => {
    if (retryTimer.current) clearTimeout(retryTimer.current)
    retryTimer.current = null
    retryAttempt.current = 0
  }, [])

  const scheduleSyncRetry = useCallback(() => {
    if (retryTimer.current) return
    const attempt = Math.min(retryAttempt.current, SYNC_RETRY_DELAYS.length - 1)
    const delay = SYNC_RETRY_DELAYS[attempt]
    retryAttempt.current += 1
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null
      setSyncRetryTick(current => current + 1)
    }, delay)
  }, [])

  useEffect(() => { accessRef.current = access }, [access])
  useEffect(() => () => clearSyncRetry(), [clearSyncRetry])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) {
      clearSyncRetry()
      hydratedKey.current = ''
      cloudWriteAllowed.current = false
      dirtyVersion.current = 0
      syncedVersion.current = 0
      workspaceIdRef.current = ''
      storageScopeRef.current = ''
      lock('Aguardando acesso')
      setWorkspaceRequest('')
      return
    }

    const requested = workspaceRequest || preferredWorkspaceId(userId)
    const key = `${userId}|${requested}`
    if (hydratedKey.current === key && ready) return

    let active = true
    const hydrationGeneration=++generation.current
    activeScope.current=null
    setBlocked('')
    clearSyncRetry()
    cloudWriteAllowed.current = false
    dirtyVersion.current = 0
    syncedVersion.current = 0
    setReady(false)
    setSync('Carregando escritório…')

    async function hydrate() {
      const result = await loadWorkspace(requested,userId)
      if (!active||currentUser.current!==userId||generation.current!==hydrationGeneration) return
      assertTenant(userId,requested,result)
      const workspaceId = String(result.workspace?.id || '')
      if (!workspaceId) throw new Error('O workspace não foi identificado.')
      const nextAccess = { workspace: result.workspace || null, membership: result.membership || null, workspaces: result.workspaces || [] }
      const remote = payloadToOffice(result.payload || {})
      const scope = storageScope(userId, workspaceId)
      const scopedLocal = loadOffice(scope,{strict:true})
      const scopedUpdatedAt = getLocalUpdatedAt(scope)

      let local = scopedLocal
      let localUpdatedAt = scopedUpdatedAt
      // Never import an unscoped legacy snapshot into another office automatically.
      let next = remote
      let remoteBase = remote
      let localSyncPending = false
      const localIsNewer = Boolean(localUpdatedAt) && timeValue(localUpdatedAt) > timeValue(result.updated_at)
      if (localIsNewer) {
        const patch = buildOfficePatch(remote, local, nextAccess)
        if (hasOfficePatch(patch)) {
          try {
            const saved = await saveWorkspace(workspaceId, patch,userId)
            if(!active||currentUser.current!==userId||generation.current!==hydrationGeneration)return
            remoteBase = payloadToOffice(saved.payload || {})
            next = remoteBase
          } catch (error) {
            if(isAccessDenied(error))throw error
            next = local
            localSyncPending = true
          }
        }
      }

      if(!active||currentUser.current!==userId||generation.current!==hydrationGeneration)return
      activeScope.current={userId,workspaceId,generation:hydrationGeneration}
      hydratedKey.current = `${userId}|${workspaceId}`
      workspaceIdRef.current = workspaceId
      storageScopeRef.current = scope
      baseOffice.current = structuredClone(remoteBase)
      accessRef.current = nextAccess
      if (localSyncPending) {
        dirtyVersion.current = 1
        syncedVersion.current = 0
      }
      saveOffice(next, scope, { touch: localSyncPending })
      setOfficeState(next)
      setAccess(nextAccess)
      setReady(true)
      cloudWriteAllowed.current = true
      setSync(localSyncPending ? 'Alterações locais pendentes · tentando sincronizar…' : 'Sincronizado · equipe')
      if (workspaceRequest !== workspaceId) setWorkspaceRequest(workspaceId)
    }

    hydrate().catch(error => {
      if (!active) return
      if(currentUser.current!==userId||generation.current!==hydrationGeneration)return
      lock(isAccessDenied(error)?'Acesso não autorizado. Entre novamente ou solicite acesso.':'Não foi possível validar seu acesso. Reconecte e tente novamente.')
    })

    return () => { active = false }
  }, [clearSyncRetry, session?.user?.id, workspaceRequest])

  useEffect(() => {
    const userId = session?.user?.id
    if (!ready || !userId || !workspaceIdRef.current) return undefined

    let cancelled = false
    async function refresh() {
      const scope=activeScope.current
      if(!valid(scope)||!cloudWriteAllowed.current)return
      try {
        const result = await loadWorkspace(scope.workspaceId,scope.userId)
        if (cancelled || !valid(scope) || dirtyVersion.current > syncedVersion.current) return
        const remote = payloadToOffice(result.payload || {})
        baseOffice.current = structuredClone(remote)
        saveOffice(remote, storageScopeRef.current, { touch: false })
        setOfficeState(remote)
        const nextAccess = { workspace: result.workspace || null, membership: result.membership || null, workspaces: result.workspaces || [] }
        accessRef.current = nextAccess
        setAccess(nextAccess)
        clearSyncRetry()
        setSync('Sincronizado · equipe')
      } catch(error) {
        if(!cancelled&&valid(scope))lock(isAccessDenied(error)?'Acesso revogado.':'Não foi possível revalidar o acesso. Reconecte e tente novamente.')
      }
    }

    const interval = setInterval(refresh, 45000)
    const onFocus = () => refresh()
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [clearSyncRetry, ready, session?.user?.id])

  useEffect(() => {
    const userId = session?.user?.id
    if (!ready || !userId || !storageScopeRef.current) return undefined

    const scope=activeScope.current
    if(!valid(scope))return undefined
    const version = dirtyVersion.current
    const hasLocalMutation = version > syncedVersion.current
    saveOffice(office, storageScopeRef.current, { touch: hasLocalMutation })
    if (!hasLocalMutation) return undefined

    if (!cloudWriteAllowed.current || !workspaceIdRef.current) {
      setSync('Modo local · alterações salvas neste navegador')
      return undefined
    }

    setSync(retryAttempt.current ? 'Tentando sincronizar novamente…' : 'Salvando para a equipe…')
    const timer = setTimeout(() => {
      if(!valid(scope))return
      const snapshot = structuredClone(office)
      const patch = buildOfficePatch(baseOffice.current, snapshot, accessRef.current)
      if (!hasOfficePatch(patch)) {
        syncedVersion.current = Math.max(syncedVersion.current, version)
        clearSyncRetry()
        if (dirtyVersion.current <= syncedVersion.current) setSync('Sincronizado · equipe')
        return
      }

      writeChain.current = writeChain.current.then(async () => {
        if (!cloudWriteAllowed.current || !valid(scope)) return
        const result = await saveWorkspace(scope.workspaceId, patch,scope.userId)
        if(!valid(scope))return
        const remote = payloadToOffice(result.payload || {})
        baseOffice.current = structuredClone(remote)
        syncedVersion.current = Math.max(syncedVersion.current, version)
        clearSyncRetry()
        if (dirtyVersion.current <= syncedVersion.current) {
          saveOffice(remote, storageScopeRef.current, { touch: false })
          setOfficeState(remote)
          setSync('Sincronizado · equipe')
        }
      }).catch(error => {
        if(!valid(scope))return
        if(isAccessDenied(error)){lock('Acesso revogado.');return}
        setSync('Falha ao sincronizar · nova tentativa automática agendada')
        scheduleSyncRetry()
      })
    }, 650)

    return () => clearTimeout(timer)
  }, [clearSyncRetry, office, ready, scheduleSyncRetry, session?.user?.id, syncRetryTick])

  const update = useCallback(recipe => setOfficeState(current => {
    if(!valid(activeScope.current)||!cloudWriteAllowed.current)return current
    const draft = structuredClone(current)
    recipe(draft)
    dirtyVersion.current += 1
    return draft
  }), [])

  useEffect(() => {
    if (!ready) return
    const result = reconcileRecurringTaskCalendar(office.tasks || [], office.clients || [])
    if (!result.changed) return
    update(draft => { draft.tasks = result.tasks })
  }, [office.clients, office.tasks, ready, update])

  const switchWorkspace = useCallback(workspaceId => {
    const id = String(workspaceId || '')
    if (!id || id === workspaceIdRef.current || dirtyVersion.current>syncedVersion.current) return
    if(!accessRef.current.workspaces.some(w=>String(w.id)===id))return
    generation.current++;activeScope.current=null;cloudWriteAllowed.current=false;setReady(false)
    clearSyncRetry()
    hydratedKey.current = ''
    setWorkspaceRequest(id)
  }, [clearSyncRetry])

  const refreshWorkspace = useCallback(async () => {
    if (!workspaceIdRef.current || dirtyVersion.current > syncedVersion.current) return false
    const scope=activeScope.current
    if(!valid(scope))return false
    const result = await loadWorkspace(scope.workspaceId,scope.userId)
    if(!valid(scope))return false
    const remote = payloadToOffice(result.payload || {})
    baseOffice.current = structuredClone(remote)
    saveOffice(remote, storageScopeRef.current, { touch: false })
    setOfficeState(remote)
    const nextAccess = { workspace: result.workspace || null, membership: result.membership || null, workspaces: result.workspaces || [] }
    accessRef.current = nextAccess
    setAccess(nextAccess)
    clearSyncRetry()
    setSync('Sincronizado · equipe')
    return true
  }, [clearSyncRetry])


  const authorized=ready&&valid(activeScope.current)
  return { office:authorized?office:payloadToOffice({}), update, ready:authorized, blocked, sync, access:authorized?access:{workspace:null,membership:null,workspaces:[]}, switchWorkspace, refreshWorkspace }
}
