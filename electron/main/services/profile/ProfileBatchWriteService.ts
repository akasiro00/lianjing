import { Knex } from 'knex';
import { IProfile } from '../../types';
import ProfileRepository from '../../repositories/ProfileRepository';
import { ProfileMerger } from '../core/ProfileMerger';
import { IDCardCleaner } from '../cleaners';
import { ProfileMapper } from '../../database/mappers/ProfileMapper';

export class ProfileBatchWriteService {
    static async batchCreateOrUpdate(knex: Knex, profiles: Partial<IProfile>[]): Promise<Map<string | number, number>> {
        const result = new Map<string | number, number>();
        const toInsert: any[] = [];
        const sourceIdToKey = new Map<string | number, string>();

        // 1. 去重和准备
        const uniqueProfiles = new Map<string, Partial<IProfile>>();

        for (const p of profiles) {
            if (!p.source_id) continue;

            let key = '';
            let idCard = p.id_card ? IDCardCleaner.clean(p.id_card) : null;

            if (idCard) key = `id:${idCard}`;
            else if (p.name) key = `name:${p.name.trim()}`;
            else continue;

            sourceIdToKey.set(p.source_id, key);

            // Mapper: 标准化输入，以便合并适用于数组/对象而不是字符串
            // 假设输入 `profiles` 可能有原始字符串或数组？
            // 理想情况下，调用者传递 Domain 对象。如果 p 来自 JSON 导入，它可能有字符串？
            // 为了安全起见，让我们先映射到 Domain？
            // 实际上，批量导入通常会构造对象。

            if (!uniqueProfiles.has(key)) {
                uniqueProfiles.set(key, p);
            } else {
                const existing = uniqueProfiles.get(key)!;
                if (key.startsWith('name:') && (p.name === '未知' || p.name === '未知人员')) {
                    // 分离
                } else {
                    const updates = ProfileMerger.merge(existing, p);
                    Object.assign(existing, updates);
                }
            }
        }

        const keys = Array.from(uniqueProfiles.keys());
        if (keys.length === 0) return result;

        // 2. 在 DB 中查找现有项
        // 优化：按身份证和姓名查询
        const idCards = keys.filter(k => k.startsWith('id:')).map(k => k.substring(3));
        const names = keys.filter(k => k.startsWith('name:')).map(k => k.substring(5));

        const existingMap = new Map<string, IProfile>(); // Key -> Profile

        // [Security] Prepare encryption check (Removed)
        // const EncryptionService = await import('../services/EncryptionService').then(m => m.default);
        const DataConfigService = await import('../DataConfigService').then(m => m.default);
        // const sensitiveFields = new Set(await DataConfigService.getSensitiveFields());

        // const isIdSensitive = sensitiveFields.has('id_card') || sensitiveFields.has('id_number');
        // const isNameSensitive = sensitiveFields.has('name') || sensitiveFields.has('opponent_name');

        if (idCards.length > 0) {
            // 分块查询
            const chunks = this.chunkArray(idCards, 200);
            for (const chunk of chunks) {
                let queryIds = [...chunk];
                // if (isIdSensitive) {
                //     const encryptedIds = chunk.map(id => EncryptionService.encryptDeterministic(id));
                //     queryIds.push(...encryptedIds);
                // }

                const found = await knex('profile_entities').whereIn('id_card', queryIds).select('*');
                found.forEach((f: any) => {
                    // Decrypt if necessary for key matching
                    let idVal = f.id_card;
                    // if (EncryptionService.isEncrypted(idVal)) {
                    //     idVal = EncryptionService.decrypt(idVal);
                    // }
                    existingMap.set(`id:${idVal}`, ProfileMapper.toDomain(f));
                });
            }
        }
        if (names.length > 0) {
            const chunks = this.chunkArray(names, 200);
            for (const chunk of chunks) {
                let queryNames = [...chunk];
                // if (isNameSensitive) {
                //     const encryptedNames = chunk.map(n => EncryptionService.encryptDeterministic(n));
                //     queryNames.push(...encryptedNames);
                // }

                const found = await knex('profile_entities').whereIn('name', queryNames).select('*');
                found.forEach((f: any) => {
                    let nameVal = f.name;
                    // if (EncryptionService.isEncrypted(nameVal)) {
                    //     nameVal = EncryptionService.decrypt(nameVal);
                    // }
                    if (!existingMap.has(`name:${nameVal}`)) existingMap.set(`name:${nameVal}`, ProfileMapper.toDomain(f));
                });
            }
        }

        // 3. 处理
        for (const [key, profile] of uniqueProfiles.entries()) {
            if (existingMap.has(key)) {
                // 更新
                const existing = existingMap.get(key)!;
                const updates = ProfileMerger.merge(existing, profile);
                updates.updated_at = knex.fn.now() as any;

                if (Object.keys(updates).length > 1) {
                    const persistenceUpdates = ProfileMapper.toPersistence(updates);
                    await ProfileRepository.update(existing.id!, persistenceUpdates, knex);
                }
                // 映射 source_id -> id 稍后通过再次查找 existingMap 处理？不。
                // 我们需要在 existingMap 中跟踪 ID
            } else {
                // 插入
                // 设置默认字段
                const insert: any = {
                    ...profile,
                    entity_type: profile.entity_type || 'person',
                    id_card: key.startsWith('id:') ? key.substring(3) : undefined,
                    name: key.startsWith('name:') ? key.substring(5) : profile.name,
                    created_at: knex.fn.now(),
                    updated_at: knex.fn.now()
                };

                // 持久化映射
                const persistenceInsert = ProfileMapper.toPersistence(insert);

                // 默认值
                const arrayFields = ['phones', 'accounts', 'addresses', 'vehicles', 'properties', 'companies', 'passports', 'tags'];
                for (const f of arrayFields) {
                    if (!persistenceInsert[f]) persistenceInsert[f] = '[]';
                }
                if (!persistenceInsert.driver_license) persistenceInsert.driver_license = '{}';
                if (!persistenceInsert.extra_data) persistenceInsert.extra_data = '{}';

                // 我们需要知道此插入属于哪个键，以便稍后更新 existingMap？
                // 批量插入返回 ID (在某些 DB 中)。SQLite/Postgres 支持返回。
                // Knex 批量插入助手？
                // 当前逻辑分离 "toInsert"。
                // 我们将 'key' 附加到对象以跟踪它？不，DB 没有 'key' 列。
                // 回退：如果我们需要映射 ID，则逐个插入？
                // 或者插入所有，然后重新查询？

                // 在此重构中，为了 "写入" 安全和简单，让我们使用单次插入，
                // 或者重构批处理。原始代码收集 `toInsert` 并进行了批量插入。
                // 假设 `toInsert` 逻辑：
                // (persistenceInsert as any)._temp_key = key; // 已移除：导致 SQL 错误

                // 实际上，让我们保持简单：目前单次插入 (性能受损但重构更安全)
                // 或者重建批处理。

                // 原始逻辑：
                // if (existing) update...
                // else toInsert.push(...)

                toInsert.push({ data: persistenceInsert, key });
            }
        }

        // 批量插入新项
        if (toInsert.length > 0) {
            const chunkSize = 100; // SQLite 限制
            for (let i = 0; i < toInsert.length; i += chunkSize) {
                const chunk = toInsert.slice(i, i + chunkSize);
                const data = chunk.map(c => c.data);

                // 我们插入，然后我们需要 ID。
                // ID 是 `result` 映射所必需的。
                // 逐个插入允许获取 ID。
                // Knex 中的批量插入：`.insert(data).returning('id')` 适用于 Postgres。SQLite？
                // SQLite `returning` 支持取决于版本。

                // 如果我们想要安全，坚持逐个插入或重新查询。
                // 鉴于这是一个重构，维护逻辑是关键。
                // 但是清理 God Class 也涉及简化此方法。
                // 我将暂时迭代并逐个插入以确保 ID 捕获。

                if (typeof (knex as any).batchInsert === 'function') {
                    await (knex as any).batchInsert('profile_entities', data, chunkSize);
                    await this.hydrateInsertedProfileIds(knex, chunk, existingMap);
                } else {
                    for (const item of chunk) {
                        const ids = await ProfileRepository.create(item.data, knex);
                        const id = ids[0];
                        existingMap.set(item.key, { id } as any);
                    }
                }
            }
        }

        // 4. 构建结果
        for (const [sourceId, key] of sourceIdToKey.entries()) {
            if (existingMap.has(key)) {
                result.set(sourceId, existingMap.get(key)!.id!);
            }
        }

        return result;
    }

    private static chunkArray(array: any[], size: number): any[][] {
        const result = [];
        for (let i = 0; i < array.length; i += size) {
            result.push(array.slice(i, i + size));
        }

        return result;
    }

    private static async hydrateInsertedProfileIds(
        knex: Knex,
        insertedItems: { data: any; key: string }[],
        existingMap: Map<string, IProfile>
    ): Promise<void> {
        const idCards = insertedItems
            .filter(item => item.key.startsWith('id:'))
            .map(item => item.key.substring(3));
        const names = insertedItems
            .filter(item => item.key.startsWith('name:'))
            .map(item => item.key.substring(5));

        if (idCards.length > 0) {
            const found = await knex('profile_entities').whereIn('id_card', idCards).select('*');
            found.forEach((row: any) => {
                if (row.id_card) existingMap.set(`id:${row.id_card}`, ProfileMapper.toDomain(row));
            });
        }

        if (names.length > 0) {
            const found = await knex('profile_entities').whereIn('name', names).select('*');
            found.forEach((row: any) => {
                if (row.name && !existingMap.has(`name:${row.name}`)) {
                    existingMap.set(`name:${row.name}`, ProfileMapper.toDomain(row));
                }
            });
        }
    }
}

export default ProfileBatchWriteService;