import {
    BankTransaction,
    CallLog,
    ProfileEntity,
    ProfileRelationship,
    ImportLog,
    Case,
    AnalysisReport,
    AnalysisResult,
    PersonalInfo,
    AccommodationLog,
    FlightDepartureRecord,
    FlightBookingRecord,
    RailwayRecord,
    Company,
    Driver,
    Vehicle,
    Violation,
    EntryExitRecord,
    RealEstateRecord,
    DataMark,
    AnalyzerProfile,
    AiPromptTemplate,
    GlobalConfig,
    ImportValidationTemplate
} from '../main/database/types';

declare module 'knex/types/tables' {
    interface Tables {
        bank_transactions: BankTransaction;
        call_logs: CallLog;
        profile_entities: ProfileEntity;
        profile_relationships: ProfileRelationship;
        profile_timeline: any; // TODO: Define Timeline interface
        profile_data_links: any; // TODO: Define DataLink interface
        import_logs: ImportLog;
        cases: Case;
        analysis_reports: AnalysisReport;
        analysis_results: AnalysisResult;
        personal_infos: PersonalInfo;
        accommodation_logs: AccommodationLog;
        flight_departure_records: FlightDepartureRecord;
        flight_booking_records: FlightBookingRecord;
        railway_records: RailwayRecord;
        business_entities: Company;
        drivers: Driver;
        vehicles: Vehicle;
        vehicle_violations: Violation;
        entry_exit_records: EntryExitRecord;
        real_estate_records: RealEstateRecord;
        data_marks: DataMark;
        analyzer_profiles: AnalyzerProfile;
        ai_prompt_templates: AiPromptTemplate;
        global_configs: GlobalConfig;
        import_validation_templates: ImportValidationTemplate;
    }
}
