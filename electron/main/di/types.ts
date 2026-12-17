/**
 * @file types.ts
 * @description 定义依赖注入的类型标识符 (Symbols)。
 */

export const TYPES = {
    AIService: Symbol.for("AIService"),
    MoneyFlowService: Symbol.for("MoneyFlowService"),
    WorkerManager: Symbol.for("WorkerManager"),
    DataConfigService: Symbol.for("DataConfigService"),
    DataImporter: Symbol.for("DataImporter"),
    FileParserService: Symbol.for("FileParserService"),
    ProfileService: Symbol.for("ProfileService"),
    SearchService: Symbol.for("SearchService"),
    EntityResolutionService: Symbol.for("EntityResolutionService"),
    AnalysisReportService: Symbol.for("AnalysisReportService"),
    DataExportService: Symbol.for("DataExportService"),
    DataService: Symbol.for("DataService"),
    FormTableParser: Symbol.for("FormTableParser"),
    GraphService: Symbol.for("GraphService"),
    ImageExtractor: Symbol.for("ImageExtractor"),
    ImportExportService: Symbol.for("ImportExportService"),
    LicenseService: Symbol.for("LicenseService"),
    MarkService: Symbol.for("MarkService"),
    MigrationEngine: Symbol.for("MigrationEngine"),
    PluginExportService: Symbol.for("PluginExportService"),
    ProfileEngine: Symbol.for("ProfileEngine"),
    RelationshipBuilder: Symbol.for("RelationshipBuilder"),
    SchemaEngine: Symbol.for("SchemaEngine"),
    TimelineBuilder: Symbol.for("TimelineBuilder"),
    DataSchema: Symbol.for("DataSchema"),
    GlobalConfigService: Symbol.for("GlobalConfigService"),
    ImportTemplateService: Symbol.for("ImportTemplateService"),
    FieldConfigService: Symbol.for("FieldConfigService"),
    IntelligenceAnalyzer: Symbol.for("IntelligenceAnalyzer"),
    InterestChainAnalyzer: Symbol.for("InterestChainAnalyzer"),
    InvestigativeReportEngine: Symbol.for("InvestigativeReportEngine"),
    PivotTableService: Symbol.for("PivotTableService")
};
