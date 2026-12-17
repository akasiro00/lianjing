import type { IpcResponse } from '../../electron/common/types';
import type { CaseApi, DataApi } from './ipc/caseDataApis';
import type { PivotApi } from './ipc/pivotApi';
import type { AnalysisApi, MoneyApi, ProfileApi } from './ipc/profileAnalysisApis';
import type {
    AiApi,
    ConfigApi,
    FavoriteApi,
    FileApi,
    LicenseApi,
    MarkApi,
    NavigationApi,
    SchemaApi,
    SearchApi
} from './ipc/systemApis';

export type { IpcResponse };

export interface IElectronAPI {
    license: LicenseApi;
    case: CaseApi;
    data: DataApi;
    file: FileApi;
    navigation: NavigationApi;
    config: ConfigApi;
    ai: AiApi;
    schema: SchemaApi;
    profile: ProfileApi;
    analysis: AnalysisApi;
    money: MoneyApi;
    search: SearchApi;
    mark: MarkApi;
    favorite: FavoriteApi;
    pivot: PivotApi;
}
