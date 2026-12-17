/**
 * @file container.ts
 * @description InversifyJS 依赖注入容器配置，绑定各类服务和管理器。
 */

import { Container } from "inversify";
import { TYPES } from "./types";
import { AIService } from "../services/AIService";
import { MoneyFlowService } from "../services/MoneyFlowService";
import { WorkerManager } from "../workers/WorkerManager";
import { DataConfigService } from "../services/DataConfigService";
import { DataImporter } from "../services/DataImporter";
import { FileParserService } from "../services/FileParserService";
import { ProfileService } from "../services/ProfileService";
import { SearchService } from "../services/SearchService";
import { EntityResolutionService } from "../services/EntityResolutionService";
import { AnalysisReportService } from "../services/AnalysisReportService";
import { DataExportService } from "../services/DataExportService";
import { DataService } from "../services/DataService";
import { FormTableParser } from "../services/FormTableParser";
import { GraphService } from "../services/GraphService";
import { ImageExtractor } from "../services/ImageExtractor";
import { ImportExportService } from "../services/ImportExportService";
import { LicenseService } from "../services/LicenseService";
import { MarkService } from "../services/MarkService";
import { MigrationEngine } from "../services/MigrationEngine";
import { PluginExportService } from "../services/PluginExportService";
import { ProfileEngine } from "../services/ProfileEngine";
import { RelationshipBuilder } from "../services/RelationshipBuilder";
import { SchemaEngine } from "../services/SchemaEngine";
import { TimelineBuilder } from "../services/TimelineBuilder";
import { IntelligenceAnalyzer } from "../services/analysis/IntelligenceAnalyzer";
import { InvestigativeReportEngine } from "../services/InvestigativeReportEngine";
import { InterestChainAnalyzer } from "../services/analysis/InterestChainAnalyzer";
import { PivotTableService } from "../services/PivotTableService";

import DataSchema from "../services/DataSchema";
import GlobalConfigService from "../services/GlobalConfigService";
import ImportTemplateService from "../services/ImportTemplateService";
import FieldConfigService from "../services/FieldConfigService";

const container = new Container();

import { IMoneyFlowService } from "../services/interfaces/IMoneyFlowService";

container.bind<AIService>(TYPES.AIService).to(AIService).inSingletonScope();
container.bind<WorkerManager>(TYPES.WorkerManager).to(WorkerManager).inSingletonScope();
container.bind<IMoneyFlowService>(TYPES.MoneyFlowService).to(MoneyFlowService).inSingletonScope();
container.bind<DataConfigService>(TYPES.DataConfigService).to(DataConfigService).inSingletonScope();
container.bind<DataImporter>(TYPES.DataImporter).to(DataImporter).inSingletonScope();
container.bind<FileParserService>(TYPES.FileParserService).to(FileParserService).inSingletonScope();
container.bind<ProfileService>(TYPES.ProfileService).to(ProfileService).inSingletonScope();
container.bind<SearchService>(TYPES.SearchService).to(SearchService).inSingletonScope();
container.bind<EntityResolutionService>(TYPES.EntityResolutionService).to(EntityResolutionService).inSingletonScope();
container.bind<AnalysisReportService>(TYPES.AnalysisReportService).to(AnalysisReportService).inSingletonScope();
container.bind<DataExportService>(TYPES.DataExportService).to(DataExportService).inSingletonScope();
container.bind<DataService>(TYPES.DataService).to(DataService).inSingletonScope();
container.bind<FormTableParser>(TYPES.FormTableParser).to(FormTableParser).inSingletonScope();
container.bind<GraphService>(TYPES.GraphService).to(GraphService).inSingletonScope();
container.bind<ImageExtractor>(TYPES.ImageExtractor).to(ImageExtractor).inSingletonScope();
container.bind<ImportExportService>(TYPES.ImportExportService).to(ImportExportService).inSingletonScope();
container.bind<LicenseService>(TYPES.LicenseService).to(LicenseService).inSingletonScope();
container.bind<MarkService>(TYPES.MarkService).to(MarkService).inSingletonScope();
container.bind<MigrationEngine>(TYPES.MigrationEngine).to(MigrationEngine).inSingletonScope();
container.bind<PluginExportService>(TYPES.PluginExportService).to(PluginExportService).inSingletonScope();
container.bind<ProfileEngine>(TYPES.ProfileEngine).to(ProfileEngine).inSingletonScope();
container.bind<RelationshipBuilder>(TYPES.RelationshipBuilder).to(RelationshipBuilder).inSingletonScope();
container.bind<SchemaEngine>(TYPES.SchemaEngine).to(SchemaEngine).inSingletonScope();
container.bind<TimelineBuilder>(TYPES.TimelineBuilder).to(TimelineBuilder).inSingletonScope();
container.bind<IntelligenceAnalyzer>(TYPES.IntelligenceAnalyzer).to(IntelligenceAnalyzer).inSingletonScope();
container.bind<InvestigativeReportEngine>(TYPES.InvestigativeReportEngine).to(InvestigativeReportEngine).inSingletonScope();
container.bind<InterestChainAnalyzer>(TYPES.InterestChainAnalyzer).to(InterestChainAnalyzer).inSingletonScope();

container.bind<DataSchema>(TYPES.DataSchema).to(DataSchema).inSingletonScope();
container.bind<GlobalConfigService>(TYPES.GlobalConfigService).to(GlobalConfigService).inSingletonScope();
container.bind<ImportTemplateService>(TYPES.ImportTemplateService).to(ImportTemplateService).inSingletonScope();
container.bind<FieldConfigService>(TYPES.FieldConfigService).to(FieldConfigService).inSingletonScope();
container.bind<PivotTableService>(TYPES.PivotTableService).to(PivotTableService).inSingletonScope();

export { container };
