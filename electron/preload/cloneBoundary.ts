export function toCloneableIpcValue<T>(value: T): T {
    if (value === undefined || value === null) return value;
    try {
        return structuredClone(value);
    } catch {
        const serialized = JSON.stringify(value, (_key, nestedValue) => (
            typeof nestedValue === 'bigint' ? Number(nestedValue) : nestedValue
        ));
        return (serialized === undefined ? undefined : JSON.parse(serialized)) as T;
    }
}
