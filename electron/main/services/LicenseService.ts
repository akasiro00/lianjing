/**
 * @file LicenseService.ts
 * @description 许可证验证服务
 * 负责生成机器码、验证许可证签名、检查有效期及硬件绑定。
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import NodeRSA from 'node-rsa';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { randomUUID } from 'crypto';
import {
    LICENSE_PRODUCT_NAME,
    LICENSE_DOCUMENT_SCHEMA_VERSION,
    LICENSE_REQUEST_SCHEMA_VERSION,
    type ExportedLicenseApplication,
    type LicenseApplicationDocument,
    type LicenseApplicationInput,
} from '../../common/license';
import * as logger from '../utils/logger';

// 平台安全的机器码获取（避开 node-machine-id 在 Linux/Kylin 上的 execSync EFAULT 崩溃）
function getSafeMachineId(): string {
    if (process.platform === 'linux') {
        try {
            if (fs.existsSync('/etc/machine-id')) {
                return fs.readFileSync('/etc/machine-id', 'utf8').trim();
            }
            if (fs.existsSync('/var/lib/dbus/machine-id')) {
                return fs.readFileSync('/var/lib/dbus/machine-id', 'utf8').trim();
            }
            // 兜底方案：取首个有效 MAC 地址
            const nets = os.networkInterfaces();
            for (const name of Object.keys(nets)) {
                for (const net of nets[name] || []) {
                    if (!net.internal && net.mac && net.mac !== '00:00:00:00:00:00') {
                        return net.mac;
                    }
                }
            }
            return 'UNKNOWN-LINUX-MACHINE-ID';
        } catch (e) {
            return 'UNKNOWN-LINUX-MACHINE-ID';
        }
    } else {
        try {
            const { machineIdSync } = require('node-machine-id');
            return machineIdSync();
        } catch (e) {
            return 'UNKNOWN-MACHINE-ID';
        }
    }
}

// Safe wrapper for electron app in Worker Thread
const getApp = () => {
    try {
        const electron = require('electron');
        return electron.app;
    } catch (e) {
        return null;
    }
};

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAghaDT8Z+etHwEf31en4R
iUebwy3LSNk02hLNKlHmTPtn1DwoNUsww0qW3bBYUGXJAfZ6/Q8vg+/7x50A94hm
zwAGLE7JaQBW0Xu3dIdO63i/X6Az46vUOCm+JkZ1jDak/M6NOR25Qn0p+7fco2yH
SYN/ro0s1eAMynAAjRtVjz/gvXr/CDmwM7MiUNo5/Al3MVV2bIQYRKevylkWXrpK
USDfTVl8F2SyOW9xi4QZtut+pI/l5vDeWqfzN7wOZZB0xAwxIgTiss4gXIDyHJeQ
OfrEJubimrr2geWVIXeQ1+iPSLPH8EorrlOaKFVxrCUTRwrR7OsfLmEhvYDaq1Du
PQIDAQAB
-----END PUBLIC KEY-----`;

export interface LicenseInfo {
    machineId: string;
    expiry?: number | null;
    type?: string;
    signature?: string;
}

export interface VerificationResult {
    valid: boolean;
    reason?: string;
    info?: LicenseInfo;
}

export interface LicenseServiceOptions {
    userDataPath?: string;
    machineId?: string;
    appVersion?: string;
    now?: () => number;
    requestIdFactory?: () => string;
    publicKey?: string;
}

import { injectable } from 'inversify';

@injectable()
export class LicenseService {
    private licensePath: string;
    private machineId: string;
    private appVersion: string;
    private now: () => number;
    private requestIdFactory: () => string;
    private publicKey: string;

    constructor(options: LicenseServiceOptions = {}) {
        const safeApp = getApp();
        const userDataPath = options.userDataPath || (safeApp ? safeApp.getPath('userData') : process.cwd());
        this.licensePath = path.join(userDataPath, 'license.dat');
        this.appVersion = options.appVersion || (safeApp ? safeApp.getVersion() : '0.0.0');
        this.now = options.now || Date.now;
        this.requestIdFactory = options.requestIdFactory || randomUUID;
        this.publicKey = options.publicKey || PUBLIC_KEY;
        try {
            this.machineId = options.machineId || getSafeMachineId();
        } catch (e) {
            logger.error('Failed to get machine ID', e);
            this.machineId = 'UNKNOWN-MACHINE-ID';
        }
    }

    /**
     * 获取当前机器码
     */
    getMachineId(): string {
        return this.machineId;
    }

    createApplicationDocument(input: LicenseApplicationInput): ExportedLicenseApplication {
        const requiredText = (value: unknown, maxLength: number, label: string): string => {
            const normalized = String(value ?? '').trim();
            if (!normalized) throw new Error(`请填写${label}`);
            return normalized.slice(0, maxLength);
        };
        const optionalText = (value: unknown, maxLength: number): string | undefined => {
            const normalized = String(value ?? '').trim().slice(0, maxLength);
            return normalized || undefined;
        };
        const organization = requiredText(input?.organization, 120, '申请单位');
        const applicant = requiredText(input?.applicant, 80, '申请人');
        const contact = requiredText(input?.contact, 120, '联系方式');
        const application: LicenseApplicationDocument = {
            schemaVersion: LICENSE_REQUEST_SCHEMA_VERSION,
            requestId: this.requestIdFactory(),
            product: LICENSE_PRODUCT_NAME,
            appVersion: this.appVersion,
            machineId: this.machineId,
            requestedAt: new Date(this.now()).toISOString(),
            organization,
            applicant,
            contact,
            ...(optionalText(input.remark, 500) ? { remark: optionalText(input.remark, 500) } : {}),
        };
        return {
            fileName: `廉镜许可证申请-${this.machineId.slice(0, 8)}.sjreq`,
            content: `${JSON.stringify(application, null, 2)}\n`,
            application,
        };
    }

    /**
     * 验证当前许可证状态
     */
    validate(): VerificationResult {
        if (!fs.existsSync(this.licensePath)) {
            return { valid: false, reason: 'License file not found' };
        }

        try {
            const licenseContent = fs.readFileSync(this.licensePath, 'utf8').trim();
            if (!licenseContent) {
                return { valid: false, reason: 'Empty license file' };
            }

            return this.verifyToken(licenseContent);

        } catch (e: any) {
            logger.error('License validation failed', e);
            return { valid: false, reason: 'Malformed license data' };
        }
    }

    /**
     * 激活许可证
     * @param licenseKey 用户输入的许可证字符串
     */
    activate(licenseKey: string): VerificationResult {
        return this.activateDocument(licenseKey);
    }

    activateDocument(documentContent: string): VerificationResult {
        try {
            const token = this.extractToken(documentContent);
            const result = this.verifyToken(token);
            if (!result.valid) return result;
            fs.mkdirSync(path.dirname(this.licensePath), { recursive: true });
            fs.writeFileSync(this.licensePath, token, { encoding: 'utf8', mode: 0o600 });
            return result;
        } catch (e) {
            return { valid: false, reason: 'Invalid license format' };
        }
    }

    private extractToken(content: string): string {
        const normalized = String(content || '').trim();
        if (!normalized.startsWith('{')) return normalized;
        const document = JSON.parse(normalized);
        if (document?.schemaVersion !== LICENSE_DOCUMENT_SCHEMA_VERSION || typeof document.license !== 'string') {
            throw new Error('Unsupported license document');
        }
        return document.license.trim();
    }

    private verifyToken(token: string): VerificationResult {
        try {
            const jsonStr = Buffer.from(token, 'base64').toString('utf8');
            const data: LicenseInfo = JSON.parse(jsonStr);
            if (!data.signature) return { valid: false, reason: 'Missing signature' };
            const payload = {
                machineId: data.machineId,
                expiry: data.expiry,
                type: data.type,
            };
            const key = new NodeRSA(this.publicKey);
            if (!key.verify(Buffer.from(JSON.stringify(payload)), data.signature, undefined, 'base64')) {
                return { valid: false, reason: 'Invalid signature' };
            }
            if (data.machineId !== this.machineId) return { valid: false, reason: 'Machine ID mismatch' };
            if (data.expiry && this.now() > data.expiry) return { valid: false, reason: 'License expired' };
            return { valid: true, info: data };
        } catch (error) {
            logger.error('License token validation failed', error);
            return { valid: false, reason: 'Malformed license data' };
        }
    }
}

export default new LicenseService();
