/**
 * @file ProfileService.ts
 * @description Profile service facade. Query, intelligence, and write concerns live in focused services.
 */

import { injectable } from 'inversify';
import { Knex } from 'knex';
import { IProfile, IEntitySearchOptions, IPCResponse } from '../types';
import { ProfileIntelligenceService } from './profile/ProfileIntelligenceService';
import { ProfileQueryService } from './profile/ProfileQueryService';
import { ProfileWriteService } from './profile/ProfileWriteService';

@injectable()
export class ProfileService {
    public static resolvePhotoPath(knex: Knex, photoPath: string | undefined): string | undefined {
        return ProfileQueryService.resolvePhotoPath(knex, photoPath);
    }

    static async findByIdCard(knex: Knex, idCard: string): Promise<IProfile | undefined> {
        return ProfileQueryService.findByIdCard(knex, idCard);
    }

    static async findByCreditCode(knex: Knex, creditCode: string): Promise<IProfile | undefined> {
        return ProfileQueryService.findByCreditCode(knex, creditCode);
    }

    static async findByIdentity(knex: Knex, identity: string, type: 'idcard' | 'phone' | 'account' | 'credit_code' = 'idcard'): Promise<IProfile | undefined> {
        return ProfileQueryService.findByIdentity(knex, identity, type);
    }

    static async getProfile(knex: Knex, profileId: number): Promise<IProfile & { linked_data?: any } | null> {
        return ProfileQueryService.getProfile(knex, profileId);
    }

    static async searchProfiles(knex: Knex, query: string, options: IEntitySearchOptions = {}): Promise<IPCResponse> {
        return ProfileQueryService.searchProfiles(knex, query, options);
    }

    static async getProfileStats(knex: Knex, profileId: number): Promise<any[]> {
        return ProfileQueryService.getProfileStats(knex, profileId);
    }

    static async getGraphData(knex: Knex, profileId: number, degree: number = 1): Promise<{ nodes: any[], edges: any[] }> {
        return ProfileQueryService.getGraphData(knex, profileId, degree);
    }

    static async mergeAllDuplicates(knex: Knex): Promise<number> {
        return ProfileIntelligenceService.mergeAllDuplicates(knex);
    }

    static async createOrUpdateProfile(knex: Knex, data: Partial<IProfile>, options: any = {}): Promise<number | null> {
        return ProfileWriteService.createOrUpdateProfile(knex, data, options);
    }

    static async batchCreateOrUpdate(knex: Knex, profiles: Partial<IProfile>[]): Promise<Map<string | number, number>> {
        return ProfileWriteService.batchCreateOrUpdate(knex, profiles);
    }

    static async linkToProfile(knex: Knex, profileId: number, sourceTable: string, sourceId: number | string, role: string = 'owner'): Promise<boolean> {
        return ProfileWriteService.linkToProfile(knex, profileId, sourceTable, sourceId, role);
    }

    static async batchLinkToProfile(knex: Knex, links: { profile_id: number, source_table: string, source_id: string | number, role?: string }[]): Promise<void> {
        return ProfileWriteService.batchLinkToProfile(knex, links);
    }

    static async unlinkAttribute(knex: Knex, profileId: number, field: string, value: string): Promise<{ success: boolean; message?: string }> {
        return ProfileWriteService.unlinkAttribute(knex, profileId, field, value);
    }
}

export default ProfileService;