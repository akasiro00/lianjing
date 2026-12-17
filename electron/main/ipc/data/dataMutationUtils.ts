import { container } from '../../di/container';
import { TYPES } from '../../di/types';

export async function dropFtsTriggers(trx: any, tableName: string): Promise<void> {
    await trx.raw(`DROP TRIGGER IF EXISTS trig_fts_insert_${tableName}`);
    await trx.raw(`DROP TRIGGER IF EXISTS trig_fts_delete_${tableName}`);
    await trx.raw(`DROP TRIGGER IF EXISTS trig_fts_update_${tableName}`);
}

export async function restoreFtsTriggers(trx: any, tableName: string, dataType: string): Promise<void> {
    const schema = container.get<any>(TYPES.DataSchema);
    await schema.ensureFtsTriggers(trx, tableName, dataType);
}

export async function clearProfiles(trx: any): Promise<void> {
    const { default: ProfileEngine } = await import('../../services/ProfileEngine');
    await ProfileEngine.clearProfiles(trx);
}
