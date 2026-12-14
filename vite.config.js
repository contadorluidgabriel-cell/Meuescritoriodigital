import {applyLazyModulesV1687} from './scripts/patch-lazy-modules-v1687.mjs'
import {applyPlatformAdminV154} from './scripts/patch-platform-admin-v154.mjs'
import {applyClientCommunicationV1664} from './scripts/patch-client-communication-v1664.mjs'
import {applyTenantSecurityV153} from './scripts/patch-tenant-security-v153.mjs'
import {applyClientCenterV1471} from './scripts/patch-client-center-v1471.mjs'
import {applyClientV147} from './scripts/patch-client-v147.mjs'
import {applyProcessV1462} from './scripts/patch-process-v1462.mjs'
import {applyProcessV146} from './scripts/patch-process-v146.mjs'
import { applyObligationV145 } from './scripts/patch-obligation-v145.mjs'
import { applyMonthNavigationV144 } from './scripts/patch-month-navigation-v144.mjs'
import { applySyncRecoveryV143 } from './scripts/patch-sync-recovery-v143.mjs'
import { applyConsolidationV143 } from './scripts/patch-consolidation-v143.mjs'
import { applyPartnerDeskGuards } from './scripts/patch-partner-desk-guards.mjs'
import { applyFinanceRoutineFixV1411 } from './scripts/patch-finance-routine-fix-v1411.mjs'
import { applyFinanceCustomizationV141 } from './scripts/patch-finance-customization-v141.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { applyThirdPartyWorkPatches } from './scripts/patch-third-party-work.mjs'
import { applyClientOutsourcingPatch } from './scripts/patch-client-outsourcing.mjs'
import { applyClientSharingPatch } from './scripts/patch-client-sharing.mjs'
import { applyTaskDeletionPatch } from './scripts/patch-task-deletion.mjs'
import { applyQuantitativeAndAvulsoPatches } from './scripts/patch-quantitative-and-avulsos.mjs'
import { applyQuantitativeDuplicatePatch } from './scripts/patch-quantitative-duplicate.mjs'
import { applyAvulsoSelectorPositionPatch } from './scripts/patch-avulso-selector-position.mjs'
import { applySharedResponsibilityPatches } from './scripts/patch-shared-responsibility.mjs'
import { applyProcessFinancePatch } from './scripts/patch-process-finance.mjs'
import { applyOfficialPdfBrandPatch } from './scripts/patch-official-pdf-brand.mjs'
import { applyFinanceEditingPatch } from './scripts/patch-finance-editing.mjs'
import { applyFinanceCompletePatch } from './scripts/patch-finance-complete.mjs'
import { applyNotificationCenterPatch } from './scripts/patch-notification-center.mjs'
import { applyPushNotificationsPatch } from './scripts/patch-push-notifications.mjs'
import { applyOperationalIntelligencePatch } from './scripts/patch-operational-intelligence.mjs'
import { applyFinanceCompleteIntelligencePatch } from './scripts/patch-finance-complete-intelligence.mjs'
import { applyMultiuserWorkspacePatch } from './scripts/patch-multiuser-workspace.mjs'
import { applyAccessRoutesPatch } from './scripts/patch-access-routes.mjs'
import { applyMultiuserFinanceV2Patch } from './scripts/patch-multiuser-finance-v2.mjs'
import { applyTaskQuickExecutionPatch } from './scripts/patch-task-quick-execution.mjs'
import { applyV12Patch } from './scripts/patch-v12.mjs'
import { applyV121Patch } from './scripts/patch-v12-1.mjs'
import { applyProcessStepStatusesPatch } from './scripts/patch-process-step-statuses.mjs'
import { applyProcessCancellationPatch } from './scripts/patch-process-cancellation.mjs'
import { applyInviteLinksPatch } from './scripts/patch-invite-links.mjs'
import { applyTaskDeadlinesPatch } from './scripts/patch-task-deadlines.mjs'
import { applyObligationDeadlinesPatch } from './scripts/patch-obligation-deadlines.mjs'
import { applyObligationsV2Patch } from './scripts/patch-obligations-v2.mjs'
import { applySharingStylesPatch } from './scripts/patch-sharing-styles.mjs'
import { applyFinancePdfPolishV2 } from './scripts/patch-finance-pdf-polish-v2.mjs'
import { applyInvoicePrintV3 } from './scripts/patch-invoice-print-v3.mjs'
import { applyResponsibilityDistributionV2Patch } from './scripts/patch-responsibility-distribution-v2.mjs'
import { applyTodayObligationFilterPatch } from './scripts/patch-today-obligation-filter.mjs'
import { applyTaskUxFixesPatch } from './scripts/patch-task-ux-fixes.mjs'
import { applyTaskHistoryCommentsPatch } from './scripts/patch-task-history-comments.mjs'
import { applyTaskCompetenciaOpcionalPatch } from './scripts/patch-task-competencia-opcional.mjs'
import { applySyncSafetyPatch } from './scripts/patch-sync-safety.mjs'
import { applyPartnerAccountingPatch } from './scripts/patch-partner-accounting.mjs'
import { applyPartnerPaymentEditorPatch } from './scripts/patch-partner-payment-editor.mjs'
import { applyPartnerForecastPatch } from './scripts/patch-partner-forecast.mjs'
import { applyPartnerFlowPatch } from './scripts/patch-partner-flow.mjs'
import { applyDepartmentsPatch } from './scripts/patch-departments.mjs'
import { applyTaskAssigneeSelectPatch } from './scripts/patch-task-assignee-select.mjs'
import { applyRemoveExternalTaskSyncPatch } from './scripts/patch-remove-external-task-sync.mjs'
import { applyTaskCalendarOnlyAudit } from './scripts/patch-task-calendar-only-audit.mjs'
import { applyDailyProductionTargetPatch } from './scripts/patch-daily-production-target.mjs'
import { applyDailyTargetVisibilityPatch } from './scripts/patch-daily-target-visibility.mjs'
import { applyTodayExpedienteDailyTargetPatch } from './scripts/patch-today-expediente-daily-target.mjs'

import { applyExpeditionV13, applyExpeditionV131, applyExpeditionV1312 } from './scripts/patch-expedition-v13.mjs'

const root = fileURLToPath(new URL('./', import.meta.url))
const payloadDir = fileURLToPath(new URL('./source-payloads/', import.meta.url))
const payloadMap = [
  ['ProcessesReact.jsx.gz.b64', 'src/components/ProcessesReact.jsx'],
  ['TasksReact.jsx.gz.b64', 'src/components/TasksReactBase.jsx'],
  ['calendar-react.css.gz.b64', 'src/calendar-react.css'],
  ['clients-react.css.gz.b64', 'src/clients-react.css'],
  ['dashboard-react.css.gz.b64', 'src/dashboard-react.css'],
  ['finance-react.css.gz.b64', 'src/finance-react.css'],
  ['migration-shell.css.gz.b64', 'src/migration-shell.css'],
  ['obligations-react.css.gz.b64', 'src/obligations-react.css'],
  ['processes-react.css.gz.b64', 'src/processes-react.css'],
  ['styles.css.gz.b64', 'src/styles.css'],
  ['tasks-react.css.gz.b64', 'src/tasks-react.css'],
]
function decodePayload(text) { return gunzipSync(Buffer.from(text.replace(/\s+/g, ''), 'base64')) }
function readLegacyChunk(index) {
  const part = String(index).padStart(2, '0')
  if (index === 2 || index === 8) return readFileSync(`${payloadDir}legacy-v10-7.html.gz.b64.part${part}a`, 'utf8') + readFileSync(`${payloadDir}legacy-v10-7.html.gz.b64.part${part}b`, 'utf8')
  return readFileSync(`${payloadDir}legacy-v10-7.html.gz.b64.part${part}`, 'utf8')
}
function restorePayloads() {
  for (const [payloadName, targetName] of payloadMap) {
    const target = `${root}${targetName}`
    if (existsSync(target)) continue
    const payload = readFileSync(`${payloadDir}${payloadName}`, 'utf8')
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, decodePayload(payload))
  }
  const legacyTarget = `${root}legacy-v10-7.html`
  if (!existsSync(legacyTarget)) {
    const chunks = Array.from({ length: 10 }, (_, index) => readLegacyChunk(index))
    writeFileSync(legacyTarget, decodePayload(chunks.join('')))
  }
}

restorePayloads()
applyThirdPartyWorkPatches(root)
applyTaskDeletionPatch(root)
applyClientOutsourcingPatch(root)
applyClientSharingPatch(root)
applyQuantitativeAndAvulsoPatches(root)
applyQuantitativeDuplicatePatch(root)
applyAvulsoSelectorPositionPatch(root)
applySharedResponsibilityPatches(root)
applyProcessFinancePatch(root)
applyOfficialPdfBrandPatch(root)
applyFinanceEditingPatch(root)
applyFinanceCompletePatch(root)
applyNotificationCenterPatch(root)
applyPushNotificationsPatch(root)
applyOperationalIntelligencePatch(root)
applyFinanceCompleteIntelligencePatch(root)
applyMultiuserWorkspacePatch(root)
applyAccessRoutesPatch(root)
applyMultiuserFinanceV2Patch(root)
applyTaskQuickExecutionPatch(root)
applyV12Patch(root)
applyV121Patch(root)
applyProcessStepStatusesPatch(root)
applyInviteLinksPatch(root)
applyTaskDeadlinesPatch(root)
applyObligationDeadlinesPatch(root)
applyObligationsV2Patch(root)
applySharingStylesPatch(root)
applyFinancePdfPolishV2(root)
applyInvoicePrintV3(root)
applyResponsibilityDistributionV2Patch(root)
applyTodayObligationFilterPatch(root)
applyTaskUxFixesPatch(root)
applyTaskHistoryCommentsPatch(root)
applyTaskCompetenciaOpcionalPatch(root)
applySyncSafetyPatch(root)
applyPartnerAccountingPatch(root)
applyPartnerPaymentEditorPatch(root)
applyPartnerForecastPatch(root)
applyPartnerFlowPatch(root)
applyDepartmentsPatch(root)
applyProcessCancellationPatch(root)
applyTaskAssigneeSelectPatch(root)
applyRemoveExternalTaskSyncPatch(root)
applyTaskCalendarOnlyAudit(root)
applyDailyProductionTargetPatch(root)
applyDailyTargetVisibilityPatch(root)
applyTodayExpedienteDailyTargetPatch(root)
applyExpeditionV13(root)
applyExpeditionV131(root)
applyExpeditionV1312(root)
applyFinanceCustomizationV141(root)
applyFinanceRoutineFixV1411(root)
applyPartnerDeskGuards(root)
applyConsolidationV143(root)
applySyncRecoveryV143(root)
applyMonthNavigationV144(root)
applyObligationV145(root)
applyProcessV146(root)
applyProcessV1462(root)
applyClientV147(root)
applyClientCenterV1471(root)
applyTenantSecurityV153(root)
applyPlatformAdminV154(root)
applyClientCommunicationV1664(root)
applyLazyModulesV1687(root)

const legacyFile = fileURLToPath(new URL('./legacy-v10-7.html', import.meta.url))
function legacyCompatibilityFile() {
  return {
    name: 'legacy-compatibility-file',
    configureServer(server) {
      server.middlewares.use('/legacy-v10-7.html', (_request, response) => {
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(readFileSync(legacyFile))
      })
    },
    closeBundle() {
      const destination = fileURLToPath(new URL('./dist/legacy-v10-7.html', import.meta.url))
      mkdirSync(dirname(destination), { recursive: true })
      // Publish the already-patched file, never the original compressed legacy payload.
      const patched = readFileSync(legacyFile, 'utf8')
      if (!patched.includes('MED_TRUSTED_EMBED_AUTH_V1')) throw new Error('Legacy authentication bridge missing from production output')
      writeFileSync(destination, patched)
    },
  }
}
// Bind the visible release to package.json after legacy build patches, without rewriting their inputs.
const releaseVersion = JSON.parse(readFileSync(`${root}package.json`, 'utf8')).version
function releaseChromeVersion() {
  return {
    name: 'med-release-chrome-version',
    enforce: 'pre',
    transform(source, id) {
      if (!id.replaceAll('\\','/').split('?')[0].endsWith('/src/components/AppChrome.jsx')) return null
      const label = /\{identity\.system\}\s*·\s*V\d+(?:\.\d+)+(?:-hotfix\.\d+)?/
      if (!label.test(source)) throw new Error('MED release label not found in AppChrome')
      return source.replace(label, () => '{identity.system} · V' + releaseVersion)
    }
  }
}
export default defineConfig({ plugins: [releaseChromeVersion(), react(), legacyCompatibilityFile()], build: { target: 'es2022' } })
