import { newAsyncContext } from 'quickjs-emscripten';

export interface QuickJsPrototypeOptions {
    timeoutMs?: number;
    memoryLimitBytes?: number;
    hostFunctions?: Record<string, (input: unknown) => unknown | Promise<unknown>>;
    guestBootstrapSource?: string;
    isCancelled?: () => boolean;
}

const DEFAULT_TIMEOUT_MS = 1000;
const DEFAULT_MEMORY_LIMIT_BYTES = 64 * 1024 * 1024;

function formatQuickJsError(value: unknown): string {
    if (value && typeof value === 'object') {
        const error = value as Record<string, unknown>;
        return [error.name, error.message, error.stack]
            .filter(Boolean)
            .map(String)
            .filter((part, index, parts) => parts.indexOf(part) === index)
            .join(': ') || JSON.stringify(error);
    }
    return String(value);
}

function createExecutionError(
    stage: string,
    error: string,
    deadline: number,
    isCancelled?: () => boolean,
): Error {
    if (isCancelled?.()) {
        return new Error(`QuickJS execution cancelled during ${stage}: ${error}`);
    }
    if (Date.now() >= deadline) {
        return new Error(`QuickJS execution timeout/interrupted during ${stage}: ${error}`);
    }
    return new Error(`QuickJS ${stage} failed: ${error}`);
}

async function awaitBeforeDeadline<T>(value: Promise<T>, deadline: number): Promise<T> {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
        throw new Error('QuickJS host function exceeded the execution deadline');
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            value,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error('QuickJS host function exceeded the execution deadline'));
                }, remainingMs);
            }),
        ]);
    } finally {
        if (timer) {
            clearTimeout(timer);
        }
    }
}

function assertJsonCompatible(
    value: unknown,
    label: string,
    seen: Set<object> = new Set(),
    depth: number = 0,
): void {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') {
        return;
    }
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            throw new Error(`${label} 包含非有限数字`);
        }
        return;
    }
    if (typeof value !== 'object') {
        throw new Error(`${label} 包含非 JSON-compatible 值：${typeof value}`);
    }
    if (depth > 32) {
        throw new Error(`${label} 嵌套层级过深`);
    }
    if (seen.has(value)) {
        throw new Error(`${label} 包含循环引用`);
    }
    seen.add(value);
    try {
        if (Array.isArray(value)) {
            for (let index = 0; index < value.length; index += 1) {
                if (!(index in value)) {
                    throw new Error(`${label}[${index}] 是稀疏数组空位`);
                }
                assertJsonCompatible(value[index], `${label}[${index}]`, seen, depth + 1);
            }
            return;
        }
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) {
            throw new Error(`${label} 必须是普通 JSON 对象`);
        }
        if (Object.getOwnPropertySymbols(value).length > 0) {
            throw new Error(`${label} 不能包含 Symbol 属性`);
        }
        for (const [key, nestedValue] of Object.entries(value)) {
            assertJsonCompatible(nestedValue, `${label}.${key}`, seen, depth + 1);
        }
    } finally {
        seen.delete(value);
    }
}

function serializeJsonCompatible(value: unknown, label: string): string {
    assertJsonCompatible(value, label);
    const json = JSON.stringify(value);
    if (json === undefined) {
        throw new Error(`${label} 必须是 JSON-compatible 值`);
    }
    return json;
}

export async function executeQuickJsPrototype(
    source: string,
    input: unknown,
    options: QuickJsPrototypeOptions = {},
): Promise<unknown> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const memoryLimitBytes = options.memoryLimitBytes ?? DEFAULT_MEMORY_LIMIT_BYTES;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new Error('timeoutMs 必须大于 0');
    }
    if (!Number.isFinite(memoryLimitBytes) || memoryLimitBytes <= 0) {
        throw new Error('memoryLimitBytes 必须大于 0');
    }
    const deadline = Date.now() + timeoutMs;
    if (options.isCancelled?.()) {
        throw new Error('QuickJS execution cancelled before initialization');
    }

    const context = await newAsyncContext();
    const runtime = context.runtime;

    runtime.setMemoryLimit(memoryLimitBytes);
    runtime.setMaxStackSize(2 * 1024 * 1024);
    runtime.setInterruptHandler(() => Date.now() >= deadline || options.isCancelled?.());

    try {
        const nativeHost = context.newObject();
        for (const [name, handler] of Object.entries(options.hostFunctions || {})) {
            const hostFunction = context.newAsyncifiedFunction(name, async (inputHandle) => {
                if (options.isCancelled?.()) {
                    throw new Error('QuickJS execution cancelled before host call');
                }
                const inputJson = context.getString(inputHandle);
                const result = await awaitBeforeDeadline(
                    Promise.resolve(handler(JSON.parse(inputJson))),
                    deadline,
                );
                if (options.isCancelled?.()) {
                    throw new Error('QuickJS execution cancelled after host call');
                }
                return context.newString(serializeJsonCompatible(result, `host.${name} 返回值`));
            });
            context.setProp(nativeHost, name, hostFunction);
            hostFunction.dispose();
        }
        context.setProp(context.global, '__hostNative', nativeHost);
        nativeHost.dispose();

        const inputHandle = context.newString(serializeJsonCompatible(input, 'input'));
        context.setProp(context.global, '__inputJson', inputHandle);
        inputHandle.dispose();

        const hostNames = Object.keys(options.hostFunctions || {});
        const hostBootstrap = hostNames.map(name => {
            const quotedName = JSON.stringify(name);
            return `${quotedName}: function (value) { return JSON.parse(nativeHost[${quotedName}](stringifyJson(value, 'host.${name} input'))); }`;
        }).join(',\n');

        const bootstrapResult = await context.evalCodeAsync(`
            globalThis.__stringifyJson = function (value, label) {
                const seen = new Set();
                function visit(current, path, depth) {
                    if (current === null || typeof current === 'string' || typeof current === 'boolean') return;
                    if (typeof current === 'number') {
                        if (!Number.isFinite(current)) throw new Error(path + ' contains non-finite number');
                        return;
                    }
                    if (typeof current !== 'object') throw new Error(path + ' contains non JSON-compatible value: ' + typeof current);
                    if (depth > 32) throw new Error(path + ' is nested too deeply');
                    if (seen.has(current)) throw new Error(path + ' contains a circular reference');
                    seen.add(current);
                    try {
                        if (Array.isArray(current)) {
                            for (let index = 0; index < current.length; index += 1) {
                                if (!(index in current)) throw new Error(path + '[' + index + '] is a sparse array hole');
                                visit(current[index], path + '[' + index + ']', depth + 1);
                            }
                            return;
                        }
                        const prototype = Object.getPrototypeOf(current);
                        if (prototype !== Object.prototype && prototype !== null) throw new Error(path + ' must be a plain JSON object');
                        if (Object.getOwnPropertySymbols(current).length > 0) throw new Error(path + ' contains Symbol properties');
                        Object.keys(current).forEach(function (key) {
                            visit(current[key], path + '.' + key, depth + 1);
                        });
                    } finally {
                        seen.delete(current);
                    }
                }
                visit(value, label, 0);
                return JSON.stringify(value);
            };
            (function () {
                const nativeHost = globalThis.__hostNative;
                const stringifyJson = globalThis.__stringifyJson;
                globalThis.host = Object.freeze({${hostBootstrap}});
                delete globalThis.__hostNative;
            })();
            globalThis.module = { exports: {} };
            globalThis.exports = globalThis.module.exports;
        `, 'analysis-plugin-host.js');
        if (bootstrapResult.error) {
            const error = formatQuickJsError(context.dump(bootstrapResult.error));
            bootstrapResult.error.dispose();
            throw createExecutionError('host initialization', error, deadline, options.isCancelled);
        }
        bootstrapResult.value.dispose();

        if (options.guestBootstrapSource) {
            const guestBootstrapResult = await context.evalCodeAsync(
                options.guestBootstrapSource,
                'analysis-plugin-sdk.js',
            );
            if (guestBootstrapResult.error) {
                const error = formatQuickJsError(context.dump(guestBootstrapResult.error));
                guestBootstrapResult.error.dispose();
                throw createExecutionError('SDK initialization', error, deadline, options.isCancelled);
            }
            guestBootstrapResult.value.dispose();
        }

        const sourceResult = await context.evalCodeAsync(source, 'algorithm.js');
        if (sourceResult.error) {
            const error = formatQuickJsError(context.dump(sourceResult.error));
            sourceResult.error.dispose();
            throw createExecutionError('algorithm loading', error, deadline, options.isCancelled);
        }
        sourceResult.value.dispose();

        const runResult = await context.evalCodeAsync(`
            if (!globalThis.module || typeof globalThis.module.exports.run !== 'function') {
                throw new Error('algorithm.js 必须通过 module.exports 导出 run');
            }
            const __result = globalThis.module.exports.run(JSON.parse(__inputJson));
            if (__result && typeof __result.then === 'function') {
                throw new Error('algorithm run() must be synchronous; SDK calls suspend transparently');
            }
            __stringifyJson(__result, 'algorithm result');
        `, 'analysis-plugin-runner.js');

        if (runResult.error) {
            const error = formatQuickJsError(context.dump(runResult.error));
            runResult.error.dispose();
            throw createExecutionError('algorithm run', error, deadline, options.isCancelled);
        }

        const outputJson = context.getString(runResult.value);
        runResult.value.dispose();
        return JSON.parse(outputJson);
    } finally {
        context.dispose();
    }
}
