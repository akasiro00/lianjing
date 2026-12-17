export interface CleaningStrategy {
    /**
     * Determines if this strategy applies to the given field and configuration.
     */
    canHandle(fieldKey: string, fieldConfig: any, row: any, mapping: any): boolean;

    /**
     * The type of strategy: 'extraction' (extracts from row) or 'cleaning' (transforms value).
     * Default is 'cleaning' if not specified (for backward compatibility, though we should be explicit).
     */
    strategyType?: 'extraction' | 'cleaning';

    /**
     * Cleans or transforms the value.
     */
    clean(value: any, fieldKey: string, fieldConfig: any, row: any, mapping: any): any;
}
