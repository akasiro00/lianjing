import { orderAnalysisResultRuntimeDependencies } from '../../../../../../electron/common/analysisResultRuntimeDependencies'

export interface ResultFrameArtifact {
  format: 'analysis-result-vue/iife-v1'
  codeHash: string
  code: string
  css: string
  dependencies: string[]
}

export type ResultFrameAction = 'queryDataset' | 'openTransactionRows' | 'exportDataset' | 'showMessage'

export type ResultFrameLifecycleMessage =
  | {
      kind: 'analysis-result-ready'
      version: 1
      token: string
      executionId: string
    }
  | {
      kind: 'analysis-result-error'
      version: 1
      token: string
      executionId: string
      message: string
    }

interface ResultFrameRequestBase {
  kind: 'analysis-result-request'
  version: 1
  token: string
  executionId: string
  requestId: string
}

export type ResultFrameRequest = ResultFrameRequestBase & (
  | {
      action: 'queryDataset'
      payload: { datasetId: string; cursor: string | null; limit: number }
    }
  | {
      action: 'openTransactionRows'
      payload: { rowIds: Array<string | number> }
    }
  | {
      action: 'exportDataset'
      payload: { datasetId: string; fileName?: string }
    }
  | {
      action: 'showMessage'
      payload: { type: 'success' | 'info' | 'warning' | 'error'; message: string }
    }
)

interface ResultFrameHtmlOptions {
  artifact: ResultFrameArtifact
  executionId: string
  token: string
  result: Record<string, unknown>
  allowedActions: ResultFrameAction[]
  runtimeSources: Record<string, string>
  elementPlusCss?: string
}

const MAX_IDENTIFIER_LENGTH = 256
const RESULT_ACTIONS = new Set<ResultFrameAction>(['queryDataset', 'openTransactionRows', 'exportDataset', 'showMessage'])

function scriptText(value: string): string {
  return value.replace(/<\/script/gi, '<\\/script')
}

function styleText(value: string): string {
  return value.replace(/<\/style/gi, '<\\/style')
}

function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function validDatasetId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_IDENTIFIER_LENGTH
}

export function parseResultFrameLifecycleMessage(
  value: unknown,
  expected: { token: string; executionId: string },
): ResultFrameLifecycleMessage | null {
  if (!value || typeof value !== 'object') return null
  const message = value as Partial<ResultFrameLifecycleMessage>
  if (message.version !== 1 || message.token !== expected.token || message.executionId !== expected.executionId) return null
  if (message.kind === 'analysis-result-ready') return message as ResultFrameLifecycleMessage
  if (message.kind !== 'analysis-result-error') return null
  if (typeof message.message !== 'string' || message.message.length < 1 || message.message.length > 2000) return null
  return message as ResultFrameLifecycleMessage
}

export function parseResultFrameRequest(
  value: unknown,
  expected: { token: string; executionId: string; allowedActions: ResultFrameAction[] },
): ResultFrameRequest | null {
  if (!value || typeof value !== 'object') return null
  const request = value as Partial<ResultFrameRequest>
  if (request.kind !== 'analysis-result-request' || request.version !== 1) return null
  if (request.token !== expected.token || request.executionId !== expected.executionId) return null
  if (typeof request.requestId !== 'string' || request.requestId.length < 1 || request.requestId.length > MAX_IDENTIFIER_LENGTH) return null
  if (!RESULT_ACTIONS.has(request.action as ResultFrameAction) || !expected.allowedActions.includes(request.action as ResultFrameAction)) return null
  const payload: any = request.payload
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null

  if (request.action === 'queryDataset') {
    if (!validDatasetId(payload.datasetId)) return null
    if (payload.cursor !== null && (typeof payload.cursor !== 'string' || payload.cursor.length > 4096)) return null
    if (!Number.isInteger(payload.limit) || payload.limit < 1 || payload.limit > 1000) return null
  } else if (request.action === 'openTransactionRows') {
    if (!Array.isArray(payload.rowIds) || payload.rowIds.length < 1 || payload.rowIds.length > 200) return null
    if (!payload.rowIds.every((id: unknown) => (
      (typeof id === 'number' && Number.isFinite(id))
      || (typeof id === 'string' && id.length > 0 && id.length <= 128)
    ))) return null
  } else if (request.action === 'exportDataset') {
    if (!validDatasetId(payload.datasetId)) return null
    if (payload.fileName !== undefined && (typeof payload.fileName !== 'string' || payload.fileName.length < 1 || payload.fileName.length > 128)) return null
  } else if (request.action === 'showMessage') {
    if (!['success', 'info', 'warning', 'error'].includes(payload.type)) return null
    if (typeof payload.message !== 'string' || payload.message.length < 1 || payload.message.length > 500) return null
  }
  return request as ResultFrameRequest
}

export function buildAnalysisResultFrameHtml(options: ResultFrameHtmlOptions): string {
  const dependencies = orderAnalysisResultRuntimeDependencies(options.artifact.dependencies)
  const scripts = dependencies.map((dependency) => {
    const source = options.runtimeSources[dependency]
    if (!source) throw new Error(`Result runtime dependency is unavailable: ${dependency}`)
    return `<script>${scriptText(source)}</script>`
  }).join('\n')
  const includeElementPlusCss = dependencies.includes('element-plus')
  const css = `${includeElementPlusCss ? options.elementPlusCss || '' : ''}\n${options.artifact.css}`
  const lifecycleBridge = `
    (() => {
      const TOKEN = ${jsonForScript(options.token)};
      const EXECUTION_ID = ${jsonForScript(options.executionId)};
      const reportError = (value) => {
        const detail = value && typeof value === 'object' && value.stack ? value.stack : value;
        const message = String(detail || 'Result page runtime error').slice(0, 2000);
        parent.postMessage({ kind: 'analysis-result-error', version: 1, token: TOKEN, executionId: EXECUTION_ID, message }, '*');
      };
      addEventListener('error', (event) => reportError(event.error || event.message));
      addEventListener('unhandledrejection', (event) => reportError(event.reason));
    })();
  `
  const bootstrap = `
    (() => {
      const TOKEN = ${jsonForScript(options.token)};
      const EXECUTION_ID = ${jsonForScript(options.executionId)};
      const RESULT = ${jsonForScript(options.result)};
      const ALLOWED_ACTIONS = new Set(${jsonForScript(options.allowedActions)});
      const pending = new Map();
      let sequence = 0;
      const cloneForMessage = (value) => {
        if (value === undefined || value === null) return value;
        try { return structuredClone(value); } catch {
          const serialized = JSON.stringify(value, (_key, nestedValue) => (
            typeof nestedValue === 'bigint' ? Number(nestedValue) : nestedValue
          ));
          return serialized === undefined ? undefined : JSON.parse(serialized);
        }
      };
      const request = (action, payload) => new Promise((resolve, reject) => {
        if (!ALLOWED_ACTIONS.has(action)) return reject(new Error('Result SDK action is not allowed: ' + action));
        const requestId = String(++sequence);
        pending.set(requestId, { resolve, reject });
        parent.postMessage({ kind: 'analysis-result-request', version: 1, token: TOKEN, executionId: EXECUTION_ID, requestId, action, payload: cloneForMessage(payload) }, '*');
      });
      const sdkMethods = {};
      ALLOWED_ACTIONS.forEach((action) => { sdkMethods[action] = (payload) => request(action, payload); });
      const ResultSdk = Object.freeze(sdkMethods);
      Object.defineProperty(globalThis, 'ResultSdk', { value: ResultSdk, writable: false, configurable: false });
      addEventListener('message', (event) => {
        if (event.source !== parent) return;
        const message = event.data;
        if (!message || message.kind !== 'analysis-result-response' || message.version !== 1) return;
        if (message.token !== TOKEN || message.executionId !== EXECUTION_ID || typeof message.requestId !== 'string') return;
        const waiter = pending.get(message.requestId);
        if (!waiter) return;
        pending.delete(message.requestId);
        if (message.ok) waiter.resolve(message.data);
        else waiter.reject(new Error(String(message.error || 'Result SDK request failed')));
      });
      const app = Vue.createApp(globalThis.AnalysisPluginResultComponent, { result: RESULT, resultSdk: ResultSdk });
      if (globalThis.ElementPlus) app.use(globalThis.ElementPlus);
      if (globalThis.ElementPlusIconsVue) Object.entries(globalThis.ElementPlusIconsVue).forEach(([name, component]) => app.component(name, component));
      app.provide('resultSdk', ResultSdk);
      app.mount('#app');
      parent.postMessage({ kind: 'analysis-result-ready', version: 1, token: TOKEN, executionId: EXECUTION_ID }, '*');
    })();
  `

  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${styleText(css)}</style></head><body><div id="app"></div>
<script>${scriptText(lifecycleBridge)}</script>
${scripts}
<script>${scriptText(options.artifact.code)}</script>
<script>${scriptText(bootstrap)}</script>
</body></html>`
}
