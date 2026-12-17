import crypto from 'crypto';

function normalizeDate(dateValue: any): any {
    if (!dateValue) {
        return '';
    }

    try {
        const date = new Date(dateValue);
        if (Number.isNaN(date.getTime())) {
            return dateValue;
        }

        const pad = (num: number) => num.toString().padStart(2, '0');
        return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    } catch {
        return dateValue;
    }
}

function buildConfiguredHashSource(row: any, typeConfig: any): string {
    let hashFields = typeConfig.fields.filter((field: any) => field.unique || field.primary);
    if (hashFields.length === 0) {
        hashFields = typeConfig.fields;
    }

    const values = hashFields.map((field: any) => {
        const value = row[field.key];
        if (field.type === 'datetime' || field.type === 'date') {
            return normalizeDate(value);
        }
        return value || '';
    });

    return values.join('|');
}

function buildFallbackHashSource(row: any, dataType: string): string {
    switch (dataType) {
        case 'bank':
            return `${normalizeDate(row.transaction_time)}|${row.transaction_amount || 0}|${row.balance_after || 0}|${row.counterparty_account || ''}|${row.remarks || ''}`;
        case 'call':
            return `${row.user_number || ''}|${row.opp_user_number || ''}|${normalizeDate(row.start_time)}|${row.duration || 0}`;
        case 'travel':
            return `${normalizeDate(row.start_time)}|${row.origin || ''}|${row.destination || ''}`;
        case 'accommodation':
            return `${normalizeDate(row.check_in_time)}|${row.hotel_name || ''}|${row.guest_name || ''}`;
        case 'property':
            return `${row.property_address || ''}|${row.owner || ''}`;
        case 'personal_info':
            return `${row.id_card || ''}|${row.name || ''}`;
        default:
            return Object.values(row).join('|');
    }
}

export function generateDataRowHash(row: any, typeConfig: any, dataType: string): string {
    const rawString = typeConfig?.fields
        ? buildConfiguredHashSource(row, typeConfig)
        : buildFallbackHashSource(row, dataType);

    return crypto.createHash('md5').update(rawString).digest('hex');
}
