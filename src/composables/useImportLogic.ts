import { computed, ref } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { MappingUtils } from '@/utils/MappingUtils'
import { useFileProcessor } from '@/composables/useFileProcessor'
import { useImportState, type Group } from './import/useImportState'
import { useImportTemplate } from './import/useImportTemplate'
import { useImportExecution } from './import/useImportExecution'
import { resolveColumnSplitsForHeaders } from '../../electron/common/importColumnSplit'
import {
    buildWorkbookCompletionAssignments,
    getWorkbookSheetGroupKey,
    type WorkbookInspectSheet,
    type WorkbookSheetRole,
} from './import/workbookCompletion'

export type { Group }

const ACCOUNT_INFO_SHEET_NAME_PATTERN = /开户|账户信息|账号信息|客户信息|账户资料|基本信息/

const isAccountInfoSheetName = (sheetName?: string) =>
    ACCOUNT_INFO_SHEET_NAME_PATTERN.test(String(sheetName || '').trim())

const getResolvedSheetRole = (
    sheet: WorkbookInspectSheet,
    completionRole?: WorkbookSheetRole,
): WorkbookSheetRole | undefined => {
    if (completionRole === 'account_info' || isAccountInfoSheetName(sheet.sheetName)) {
        return 'account_info'
    }
    return completionRole
}

export const shouldShowImportSheet = (
    sheet: WorkbookInspectSheet,
    completionRole?: WorkbookSheetRole,
) => getResolvedSheetRole(sheet, completionRole) !== 'account_info'

export function useImportLogic() {
    const state = useImportState();
    const { groups, activeGroupKey } = state;

    // 文件处理器
    const {
        selectingFile,
        isReadingFiles,
        loading,
        readingProgress,
        triggerAddFiles: selectFiles,
        readFilesChunked
    } = useFileProcessor();

    // 文档解密弹窗状态
    const passwordPromptVisible = ref(false);
    const lockedFiles = ref<Array<{ filePath: string; fileName: string }>>([]);
    const unlockingPasswords = ref(false);
    const passwordPromptError = ref('');

    // 计算属性
    const hasFiles = computed(() => Object.keys(groups.value).length > 0)
    const totalFiles = computed(() => Object.values(groups.value).reduce((sum, g) => sum + g.files.length, 0))

    // 方法
    const triggerAddFiles = () => {
        selectFiles((filePaths) => {
            processFiles(filePaths);
        });
    };

    const ingestSheets = async (rawSheets: WorkbookInspectSheet[]) => {
        const completionAssignments = buildWorkbookCompletionAssignments(rawSheets);
        const lockedMap = new Map<string, { filePath: string; fileName: string }>();
        const autoDecryptedFiles = new Set<string>();

        for (const sheet of rawSheets) {
            if (sheet.errorCode === 'PASSWORD_REQUIRED') {
                if (!lockedMap.has(sheet.filePath)) {
                    lockedMap.set(sheet.filePath, {
                        filePath: sheet.filePath,
                        fileName: sheet.fileName || sheet.filePath,
                    });
                }
                continue;
            }

            if (sheet.error) {
                ElMessage.error(`读取文件 [${sheet.fileName || sheet.filePath}] 失败: ${sheet.error}`);
                continue;
            }

            if (sheet.decrypted) {
                autoDecryptedFiles.add(sheet.filePath);
            }

            const groupKey = getWorkbookSheetGroupKey(sheet)
            const completion = completionAssignments[groupKey];
            const sheetRole = getResolvedSheetRole(sheet, completion?.sheetRole);
            const existingGroup = groups.value[groupKey]

            if (!shouldShowImportSheet(sheet, completion?.sheetRole)) {
                if (existingGroup) delete groups.value[groupKey]
                if (activeGroupKey.value === groupKey) {
                    activeGroupKey.value = Object.keys(groups.value)[0] || null
                }
                continue
            }

            if (existingGroup) {
                existingGroup.completionValues = completion?.completionValues || {}
                existingGroup.completionSources = completion?.completionSources || {}
                existingGroup.sheetRole = sheetRole
                existingGroup.adapterId = sheet.adapterId
                existingGroup.sheetName = sheet.sheetName || 'default'
                existingGroup.filePath = sheet.filePath
                existingGroup.files = [sheet.filePath]
                existingGroup.headers = Array.isArray(sheet.headers) ? sheet.headers : existingGroup.headers
                existingGroup.previewData = Array.isArray(sheet.preview) ? sheet.preview : existingGroup.previewData
                existingGroup.formData = sheet.formData || null
                existingGroup.isFormStyle = sheet.isFormStyle || false
                existingGroup.fileSize = sheet.fileSize

                continue
            }

            if (!groups.value[groupKey]) {
                // 若 headers 异常，给个默认空数组防爆
                const safeHeaders = Array.isArray(sheet.headers) ? sheet.headers : [];
                const matchedTemplate = await MappingUtils.autoMatchTemplate(
                    safeHeaders,
                    sheet.recommendedTemplateId,
                );
                const detectedType = sheet.adapterId ? 'bank' : matchedTemplate.detectedType
                const detectedTemplate = matchedTemplate.detectedTemplate?.dataType === detectedType
                    ? matchedTemplate.detectedTemplate
                    : null
                const matchScore = detectedTemplate ? matchedTemplate.matchScore : 0
                const mapping = detectedTemplate ? matchedTemplate.mapping : {}

                groups.value[groupKey] = {
                    headers: safeHeaders,
                    files: [sheet.filePath],
                    sheetName: sheet.sheetName || 'default',
                    filePath: sheet.filePath,
                    previewData: Array.isArray(sheet.preview) ? sheet.preview : [],
                    isFormStyle: sheet.isFormStyle || false,
                    formData: sheet.formData || null, // default to null if false boolean
                    mapping,
                    columnSplits: resolveColumnSplitsForHeaders(
                        detectedTemplate?.columnSplits,
                        safeHeaders,
                    ),
                    debitCreditMappings: { ...(detectedTemplate?.debitCreditMappings || {}) },
                    customValues: {},
                    templateDefaults: { ...(detectedTemplate?.defaults || {}) },
                    completionValues: completion?.completionValues || {},
                    completionSources: completion?.completionSources || {},
                    sheetRole,
                    adapterId: sheet.adapterId,
                    dataType: detectedType,
                    templateName: detectedTemplate ? detectedTemplate.name : null,
                    selectedTemplateId: detectedTemplate ? detectedTemplate.id : undefined,
                    matchScore: matchScore > 0 ? matchScore : undefined,
                    status: detectedType ? 'matched' : 'pending',
                    fileSize: sheet.fileSize
                }

                if (!activeGroupKey.value) activeGroupKey.value = groupKey
            }
        }

        return {
            lockedList: Array.from(lockedMap.values()),
            autoDecryptedCount: autoDecryptedFiles.size,
        };
    }

    const processFiles = async (filePaths: string[]) => {
        try {
            const rawSheets = await readFilesChunked(filePaths) as WorkbookInspectSheet[];
            const { lockedList, autoDecryptedCount } = await ingestSheets(rawSheets);

            if (autoDecryptedCount > 0) {
                ElMessage.success(`已自动解密 ${autoDecryptedCount} 个加密文档`);
            }

            if (lockedList.length > 0) {
                lockedFiles.value = lockedList;
                passwordPromptError.value = '';
                passwordPromptVisible.value = true;
            }
        } catch (error: any) {
            console.error('[Import] Error processing files:', error);
            ElMessageBox.alert(`读取或匹配文件时出错: ${error.message}`, '错误', { type: 'error' });
        } finally {
            // 这个状态通常在 readFilesChunked 里面设 false，但如果发生严重抛出这里兜底
            isReadingFiles.value = false;
            loading.value = false;
        }
    }

    const submitManualPassword = async (payload: {
        password: string;
        saveToVault: boolean;
        passwordName: string;
    }) => {
        if (!lockedFiles.value.length) {
            passwordPromptVisible.value = false;
            return;
        }
        unlockingPasswords.value = true;
        passwordPromptError.value = '';
        try {
            const res = await (window.electronAPI?.file as any).unlockFiles({
                filePaths: lockedFiles.value.map((f) => f.filePath),
                password: payload.password,
                saveToVault: payload.saveToVault,
                passwordName: payload.passwordName,
            });

            if (res?.sheets?.length) {
                await ingestSheets(res.sheets as WorkbookInspectSheet[]);
            }

            const unlockedCount = Array.isArray(res?.unlockedFiles) ? res.unlockedFiles.length : 0;
            const remaining = Array.isArray(res?.remainingFiles) ? res.remainingFiles : [];

            if (unlockedCount === 0) {
                passwordPromptError.value = res?.error || '密码不正确，未能解密任何文档，请重试';
                return;
            }

            const savedHint = res?.savedToVault
                ? (res.savedPasswordCreated ? '，密码已保存到密码管理' : '，密码已在密码管理中存在')
                : '';

            if (remaining.length === 0) {
                passwordPromptVisible.value = false;
                lockedFiles.value = [];
                ElMessage.success(`已成功解密 ${unlockedCount} 个文档${savedHint}`);
            } else {
                lockedFiles.value = remaining;
                passwordPromptError.value = `已解密 ${unlockedCount} 个文档${savedHint}；剩余 ${remaining.length} 个文档密码不匹配，请继续输入`;
                ElMessage.success(`已解密 ${unlockedCount} 个文档，请为剩余 ${remaining.length} 个文档输入密码`);
            }
        } catch (error: any) {
            passwordPromptError.value = error?.message || '解密失败，请重试';
        } finally {
            unlockingPasswords.value = false;
        }
    }

    const closePasswordPrompt = () => {
        passwordPromptVisible.value = false;
        lockedFiles.value = [];
        passwordPromptError.value = '';
    }

    const removeGroup = (key: string) => {
        delete groups.value[key]
        if (activeGroupKey.value === key) {
            activeGroupKey.value = Object.keys(groups.value)[0] || null
        }
    }

    const resetImport = () => {
        if (hasFiles.value) {
            ElMessageBox.confirm('确定要放弃当前导入吗？', '提示', { type: 'warning' })
                .then(() => {
                    groups.value = {}
                    activeGroupKey.value = null
                }).catch(() => { })
        }
    }

    const {
        updateMapping,
        updateDebitCreditMappings,
        updateColumnSplit,
        applyTemplate,
        resolveCustomValues,
    } = useImportTemplate(state);

    const {
        executeImport, handleForceRowImport, handleRetryImport,
        handleDiscardErrorFile, handleDiscardRemainingErrors,
        rebuildIndex, closeResultDialog
    } = useImportExecution(state, removeGroup);

    return {
        ...state,
        hasFiles,
        totalFiles,
        isReadingFiles,
        readingProgress,
        passwordPromptVisible,
        lockedFiles,
        unlockingPasswords,
        passwordPromptError,
        submitManualPassword,
        closePasswordPrompt,
        triggerAddFiles,
        processFiles,
        removeGroup,
        resetImport,
        updateMapping,
        updateDebitCreditMappings,
        updateColumnSplit,
        applyTemplate,
        resolveCustomValues,
        executeImport,
        handleForceRowImport,
        handleRetryImport,
        handleDiscardErrorFile,
        handleDiscardRemainingErrors,
        rebuildIndex,
        closeResultDialog
    }
}
