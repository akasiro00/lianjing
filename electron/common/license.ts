export const LICENSE_REQUEST_SCHEMA_VERSION = 'sjfx-license-request/v1' as const;
export const LICENSE_DOCUMENT_SCHEMA_VERSION = 'sjfx-license/v1' as const;
export const LICENSE_PRODUCT_NAME = '廉镜数据分析系统';

export interface LicenseApplicationInput {
    organization: string;
    applicant: string;
    contact: string;
    remark?: string;
}

export interface LicenseApplicationDocument extends LicenseApplicationInput {
    schemaVersion: typeof LICENSE_REQUEST_SCHEMA_VERSION;
    requestId: string;
    product: typeof LICENSE_PRODUCT_NAME;
    appVersion: string;
    machineId: string;
    requestedAt: string;
}

export interface ExportedLicenseApplication {
    fileName: string;
    content: string;
    application: LicenseApplicationDocument;
}

export interface LicenseDocument {
    schemaVersion: typeof LICENSE_DOCUMENT_SCHEMA_VERSION;
    requestId: string;
    issuedAt: string;
    license: string;
}
