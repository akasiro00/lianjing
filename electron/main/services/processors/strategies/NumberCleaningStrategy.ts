import { CleaningStrategy } from './CleaningStrategy';

export class NumberCleaningStrategy implements CleaningStrategy {
    strategyType: 'extraction' | 'cleaning' = 'cleaning';

    canHandle(fieldKey: string, fieldConfig: any, row: any, mapping: any): boolean {
        // Handle 'amount' field specifically for absolute value logic
        // Or any numeric field that needs standard number cleaning (though DataMapper does some already)
        // For now, let's focus on the specific 'amount' absolute value logic which was hardcoded
        return fieldKey === 'amount';
    }

    clean(value: any, fieldKey: string, fieldConfig: any, row: any, mapping: any): any {
        if (value !== null && value !== undefined) {
            const num = Number(value);
            if (!isNaN(num)) {
                // For 'amount' field, always return absolute value
                if (fieldKey === 'amount') {
                    return Math.abs(num);
                }
                return num;
            }
        }
        return value;
    }
}
