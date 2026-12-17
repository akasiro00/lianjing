/**
 * @file types.ts
 * @description Database table type definitions
 */

export interface BankTransaction {
    id: number;
    case_id?: number;
    account_name: string;
    account: string;
    card_number: string;
    id_card?: string;
    phone?: string;
    debit_credit_flag?: string;
    transaction_type?: string;
    transaction_time: string; // SQLite stores dates as strings
    amount: number;
    balance?: number;
    opponent_name?: string;
    opponent_card_number?: string;
    opponent_account?: string;
    opponent_id_card?: string;
    opponent_bank?: string;
    summary?: string;
    remark?: string;
    sub_serial_number?: string;
    trading_outlet?: string;
    subject_code?: string;
    teller_code?: string;
    subject_name?: string;
    branch_name?: string;
    sub_account?: string;
    serial_number?: string;
    merchant?: string;
    bank_name?: string;
    ip_address?: string;
    mac_address?: string;
    device_info?: string;
    currency?: string;
    open_date?: string;
    open_org_code?: string;
    open_org_name?: string;
    account_status?: string;
    machine_time?: string;
    transaction_code?: string;
    ticket_number?: string;
    channel?: string;
    service_interface?: string;
    terminal_number?: string;
    event_number?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
    updated_at?: string;
    row_hash?: string;
    extra_data?: string;
}

export interface CallLog {
    id: number;
    case_id?: number;
    account_name: string;
    id_card?: string;
    phone: string;
    call_time: string;
    duration?: number;
    opponent_name?: string;
    other_number: string;
    call_type?: string;
    location?: string;
    base_station?: string;
    imei?: string;
    imsi?: string;
    home_area?: string;
    transfer_number?: string;
    roaming_area?: string;
    lac_id?: string;
    station_name?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
    updated_at?: string;
    row_hash?: string;
    extra_data?: string;
}

export interface ProfileEntity {
    id: number;
    entity_type: 'person' | 'company';
    id_card?: string;
    credit_code?: string;
    name?: string;
    gender?: string;
    birth_date?: string;
    ethnic?: string;
    province?: string;
    photo_path?: string;
    phones?: string; // JSON
    accounts?: string; // JSON
    companies?: string; // JSON
    vehicles?: string; // JSON
    properties?: string; // JSON
    passports?: string; // JSON
    driver_license?: string; // JSON
    addresses?: string; // JSON
    extra_data?: string; // JSON
    source_table?: string;
    source_id?: number;
    risk_score?: number;
    tags?: string; // JSON
    created_at?: string;
    updated_at?: string;
}

export interface ProfileRelationship {
    id: number;
    source_identifier: string;
    target_name?: string;
    target_identifier: string;
    source_profile_id?: number;
    target_profile_id?: number;
    relation_type: string;
    weight?: number;
    details?: string; // JSON
    created_at?: string;
    updated_at?: string;
}

export interface ImportLog {
    id: number;
    case_id?: number;
    file_name?: string;
    file_hash?: string;
    sheet_name?: string;
    data_type?: string;
    file_path?: string;
    imported_count?: number;
    status?: string;
    import_time?: string;
    created_at?: string;
}

export interface Case {
    id: number;
    case_name: string;
    case_status: string;
    case_number: string;
    created_time?: string;
    case_start_time?: string;
    password?: string;
    description?: string;
    closed_status?: number;
    db_path?: string;
}

export interface AnalysisReport {
    id: number;
    algorithm_id: string;
    algorithm_name?: string;
    subject_id?: string;
    subject_name?: string;
    parameters?: string; // JSON
    result_count?: number;
    status?: string;
    created_at?: string;
}

export interface AnalysisResult {
    id: number;
    report_id: number;
    content: string; // JSON
    indexed_score?: number;
    indexed_amount?: number;
}

export interface PersonalInfo {
    id: number;
    name: string;
    id_card: string;
    gender?: string;
    birth_date?: string;
    ethnic?: string;
    address?: string;
    phone?: string;
    workplace?: string;
    position?: string;
    education?: string;
    political_status?: string;
    marital_status?: string;
    occupation?: string;
    province?: string;
    native_place?: string;
    other_address?: string;
    blood_type?: string;
    former_name?: string;
    alias?: string;
    height?: string;
    appearance?: string;
    military_status?: string;
    zodiac?: string;
    chinese_zodiac?: string;
    behavior_tags?: string;
    extra_data?: string;
    row_hash?: string;
    created_at?: string;
}

export interface AccommodationLog {
    id: number;
    name: string;
    id_card: string;
    phone?: string;
    hotel_name: string;
    check_in_time?: string;
    check_out_time?: string;
    room_number?: string;
    address?: string;
    hotel_area?: string;
    hotel_manager?: string;
    room_count?: number;
    bed_count?: number;
    police_station?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface FlightDepartureRecord {
    id: number;
    name: string;
    id_card: string;
    phone?: string;
    flight_date?: string;
    departure_airport?: string;
    arrival_airport?: string;
    airline?: string;
    flight_number?: string;
    departure_time?: string;
    arrival_time?: string;
    seat_number?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface FlightBookingRecord {
    id: number;
    name: string;
    id_card: string;
    phone?: string;
    booking_time?: string;
    flight_date?: string;
    departure_time?: string;
    departure_airport?: string;
    arrival_airport?: string;
    arrival_date?: string;
    arrival_time?: string;
    airline?: string;
    flight_number?: string;
    ticket_status?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface RailwayRecord {
    id: number;
    name: string;
    id_card: string;
    phone?: string;
    train_number: string;
    departure_station?: string;
    arrival_station?: string;
    departure_time?: string;
    seat_number?: string;
    carriage_number?: string;
    ticket_number?: string;
    seat_type?: string;
    ticket_agent?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface Company {
    id: number;
    enterprise_name: string;
    credit_code: string;
    legal_rep?: string;
    id_card: string;
    phone?: string;
    registered_capital?: string;
    establishment_date?: string;
    address?: string;
    business_scope?: string;
    status?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface Driver {
    id: number;
    name: string;
    id_card: string;
    phone?: string;
    gender?: string;
    birth_date?: string;
    license_type?: string;
    file_number?: string;
    issue_date?: string;
    valid_start_date?: string;
    valid_end_date?: string;
    license_status?: string;
    points?: number;
    contact_address?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface Vehicle {
    id: number;
    plate_number: string;
    plate_type?: string;
    owner?: string;
    phone?: string;
    brand?: string;
    vin?: string;
    engine_number?: string;
    vehicle_type?: string;
    color?: string;
    register_date?: string;
    status?: string;
    address?: string;
    id_card?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface Violation {
    id: number;
    plate_number: string;
    violation_time: string;
    violation_address?: string;
    behavior?: string;
    penalty_points?: number;
    party_name?: string;
    phone?: string;
    license_number?: string;
    processing_office?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface EntryExitRecord {
    id: number;
    name: string;
    id_card?: string;
    doc_type?: string;
    doc_number: string;
    issue_date?: string;
    expiry_date?: string;
    issue_authority?: string;
    destination?: string;
    household_address?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface RealEstateRecord {
    id: number;
    name: string;
    id_type?: string;
    id_card: string;
    phone?: string;
    unit_number?: string;
    address?: string;
    area?: number;
    usage_type?: string;
    property_nature?: string;
    completion_date?: string;
    land_use_start?: string;
    land_use_end?: string;
    certificate_number?: string;
    registration_authority?: string;
    original_file_id?: string;
    row_index?: number;
    created_at?: string;
}

export interface DataMark {
    id: number;
    target_table: string;
    target_id: string;
    mark_style: string;
    comment?: string;
    created_at?: string;
}

export interface AnalyzerProfile {
    id: number;
    name: string;
    configs: string; // JSON
    description?: string;
    updated_at?: string;
}

export interface AiPromptTemplate {
    id: number;
    scene_key: string;
    template?: string;
    updated_at?: string;
}

export interface GlobalConfig {
    id: number;
    key: string;
    value?: string;
    description?: string;
    updated_at?: string;
}

export interface ImportValidationTemplate {
    id: number;
    name: string;
    data_type: string;
    mappings: string; // JSON
    is_system?: boolean;
    created_at?: string;
    updated_at?: string;
}
