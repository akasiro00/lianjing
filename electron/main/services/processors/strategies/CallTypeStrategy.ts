import { CleaningStrategy } from './CleaningStrategy';

export class CallTypeStrategy implements CleaningStrategy {
    strategyType: 'extraction' | 'cleaning' = 'cleaning';

    canHandle(fieldKey: string, fieldConfig: any, row: any, mapping: any): boolean {
        return fieldKey === 'call_type';
    }

    clean(value: any, fieldKey: string, fieldConfig: any, row: any, mapping: any): any {
        if (typeof value === 'string') {
            if (value.includes('主')) {
                return '主叫';
            } else if (value.includes('被')) {
                return '被叫';
            }
        }
        return value;
    }
}
