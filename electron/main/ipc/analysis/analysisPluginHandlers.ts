import { registerAnalysisPivotFilterHandlers } from './analysisPivotFilterHandlers';
import { registerAnalysisPluginCatalogHandlers } from './analysisPluginCatalogHandlers';
import { registerAnalysisPluginV1Handlers } from './analysisPluginV1Handlers';

export function registerAnalysisPluginHandlers(): void {
    registerAnalysisPluginCatalogHandlers();
    registerAnalysisPluginV1Handlers();
    registerAnalysisPivotFilterHandlers();
}
