-- WiseTech Point — DDL completo (gerado a partir das migrations; somente referência).
-- Fonte oficial: backend/prisma/migrations (aplicadas com 'prisma migrate deploy').

-- >>> prisma/migrations/20261215183534_init/migration.sql
-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ScheduleType" AS ENUM ('FIXED', 'ROTATION', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "OvertimePolicy" AS ENUM ('NONE', 'PAYROLL', 'TIME_BANK', 'MANUAL');

-- CreateEnum
CREATE TYPE "DeviceConnector" AS ENUM ('ISAPI', 'PUSH_SDK', 'HIKCENTRAL_OPENAPI', 'MANUAL_IMPORT', 'DEMO');

-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('NOT_CONFIGURED', 'UNKNOWN', 'ONLINE', 'OFFLINE', 'ERROR');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED');

-- CreateEnum
CREATE TYPE "EventSource" AS ENUM ('DEVICE', 'IMPORT', 'DEMO');

-- CreateEnum
CREATE TYPE "EventProcessingStatus" AS ENUM ('PENDING', 'PROCESSED', 'UNMATCHED', 'IGNORED', 'ERROR');

-- CreateEnum
CREATE TYPE "TimeRecordOrigin" AS ENUM ('DEVICE', 'IMPORT', 'MANUAL', 'DEMO');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('NORMAL', 'LATE', 'ABSENT', 'INCOMPLETE', 'EARLY_LEAVE', 'OVERTIME', 'PENDING_REVIEW', 'DAY_OFF', 'HOLIDAY');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('ADD_PUNCH', 'DISREGARD_PUNCH', 'ALLOWANCE');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AbsenceType" AS ENUM ('JUSTIFIED_ABSENCE', 'UNJUSTIFIED_ABSENCE', 'LATE', 'EARLY_LEAVE', 'PARTIAL_ABSENCE', 'MEDICAL_CERTIFICATE', 'AUTHORIZED_DAY_OFF', 'INCOMPLETE_RECORD', 'OTHER');

-- CreateEnum
CREATE TYPE "OccurrenceOrigin" AS ENUM ('SYSTEM', 'MANUAL');

-- CreateEnum
CREATE TYPE "OvertimeDestination" AS ENUM ('UNDEFINED', 'PAYROLL', 'TIME_BANK');

-- CreateEnum
CREATE TYPE "TimeBankTxType" AS ENUM ('CREDIT', 'DEBIT', 'COMPENSATION', 'ADJUSTMENT', 'EXPIRATION', 'REVERSAL');

-- CreateEnum
CREATE TYPE "TimeBankTxOrigin" AS ENUM ('OVERTIME', 'ATTENDANCE', 'MANUAL', 'IMPORT');

-- CreateEnum
CREATE TYPE "HolidayType" AS ENUM ('NATIONAL', 'STATE', 'MUNICIPAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "ImportFileType" AS ENUM ('CSV', 'TXT', 'XLSX');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('UPLOADED', 'MAPPED', 'VALIDATED', 'CONFIRMED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ImportItemStatus" AS ENUM ('PENDING', 'VALID', 'DUPLICATE', 'ERROR', 'IMPORTED', 'IGNORED');

-- CreateEnum
CREATE TYPE "NotificationSeverity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR');

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "legal_name" VARCHAR(200),
    "cnpj" VARCHAR(14),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'America/Manaus',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "module" VARCHAR(40) NOT NULL,
    "description" VARCHAR(200) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(200),
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(200) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "password_changed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deactivated_at" TIMESTAMPTZ(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(64) NOT NULL,
    "user_agent" VARCHAR(400),
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_reason" VARCHAR(60),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "requested_ip" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" UUID NOT NULL,
    "email" VARCHAR(200) NOT NULL,
    "user_id" UUID,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(400),
    "success" BOOLEAN NOT NULL,
    "reason" VARCHAR(60),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(250),
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "registration" VARCHAR(30) NOT NULL,
    "email" VARCHAR(200),
    "phone" VARCHAR(20),
    "position_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "admission_date" DATE NOT NULL,
    "termination_date" DATE,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "external_device_id" VARCHAR(64),
    "administrative_notes" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deactivated_at" TIMESTAMPTZ(3),

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedules" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(250),
    "type" "ScheduleType" NOT NULL DEFAULT 'FIXED',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedule_versions" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "weekly_minutes" INTEGER NOT NULL,
    "tolerance_entry_minutes" INTEGER NOT NULL DEFAULT 0,
    "tolerance_exit_minutes" INTEGER NOT NULL DEFAULT 0,
    "daily_tolerance_minutes" INTEGER NOT NULL DEFAULT 0,
    "min_break_minutes" INTEGER NOT NULL DEFAULT 0,
    "night_start_minute" INTEGER NOT NULL DEFAULT 1320,
    "night_end_minute" INTEGER NOT NULL DEFAULT 300,
    "reduced_night_hour" BOOLEAN NOT NULL DEFAULT false,
    "overtime_policy" "OvertimePolicy" NOT NULL DEFAULT 'MANUAL',
    "time_bank_enabled" BOOLEAN NOT NULL DEFAULT false,
    "time_bank_expiration_days" INTEGER,
    "legal_instrument" VARCHAR(200),
    "cycle_length_days" INTEGER,
    "cycle_anchor_date" DATE,
    "change_reason" VARCHAR(300),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_schedule_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_days" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "day_index" INTEGER NOT NULL,
    "is_workday" BOOLEAN NOT NULL DEFAULT true,
    "start_minute" INTEGER,
    "end_minute" INTEGER,
    "break_start_minute" INTEGER,
    "break_end_minute" INTEGER,
    "expected_minutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "schedule_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_assignments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "reason" VARCHAR(300),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "manufacturer" VARCHAR(60) NOT NULL DEFAULT 'Hikvision',
    "model" VARCHAR(80),
    "serial_number" VARCHAR(80),
    "connector" "DeviceConnector" NOT NULL DEFAULT 'MANUAL_IMPORT',
    "host" VARCHAR(255),
    "port" INTEGER,
    "use_https" BOOLEAN NOT NULL DEFAULT true,
    "username" VARCHAR(100),
    "credentials_encrypted" TEXT,
    "timezone" VARCHAR(64),
    "status" "DeviceStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "last_communication_at" TIMESTAMPTZ(3),
    "last_sync_at" TIMESTAMPTZ(3),
    "sync_cursor" VARCHAR(200),
    "last_error" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_sync_logs" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "status" "SyncStatus" NOT NULL DEFAULT 'RUNNING',
    "received" INTEGER NOT NULL DEFAULT 0,
    "inserted" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "triggered_by_id" UUID,

    CONSTRAINT "device_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_events" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "device_id" UUID,
    "import_id" UUID,
    "source" "EventSource" NOT NULL,
    "external_event_id" VARCHAR(120),
    "external_employee_id" VARCHAR(64),
    "employee_id" UUID,
    "event_time" TIMESTAMPTZ(3) NOT NULL,
    "dedup_key" VARCHAR(200) NOT NULL,
    "raw_payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processing_status" "EventProcessingStatus" NOT NULL DEFAULT 'PENDING',
    "processing_error" TEXT,
    "processed_at" TIMESTAMPTZ(3),

    CONSTRAINT "device_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_records" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "device_event_id" UUID,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "reference_date" DATE NOT NULL,
    "origin" "TimeRecordOrigin" NOT NULL,
    "nsr" VARCHAR(30),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_days" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "schedule_version_id" UUID,
    "expected_minutes" INTEGER NOT NULL DEFAULT 0,
    "worked_minutes" INTEGER NOT NULL DEFAULT 0,
    "break_minutes" INTEGER NOT NULL DEFAULT 0,
    "late_minutes" INTEGER NOT NULL DEFAULT 0,
    "early_leave_minutes" INTEGER NOT NULL DEFAULT 0,
    "overtime_minutes" INTEGER NOT NULL DEFAULT 0,
    "night_minutes" INTEGER NOT NULL DEFAULT 0,
    "allowance_minutes" INTEGER NOT NULL DEFAULT 0,
    "balance_minutes" INTEGER NOT NULL DEFAULT 0,
    "status" "AttendanceStatus" NOT NULL,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "punches" JSONB NOT NULL DEFAULT '[]',
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "engine_version" VARCHAR(20) NOT NULL DEFAULT '1',

    CONSTRAINT "attendance_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_adjustments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "time_record_id" UUID,
    "punch_time" TIMESTAMPTZ(3),
    "minutes" INTEGER,
    "reason" VARCHAR(500) NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'APPROVED',
    "created_by_id" UUID NOT NULL,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "absences" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "attendance_day_id" UUID,
    "type" "AbsenceType" NOT NULL,
    "origin" "OccurrenceOrigin" NOT NULL DEFAULT 'MANUAL',
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "minutes" INTEGER,
    "description" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "created_by_id" UUID,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "absences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "justifications" (
    "id" UUID NOT NULL,
    "absence_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "attachment_name" VARCHAR(255),
    "attachment_path" VARCHAR(500),
    "attachment_mime" VARCHAR(100),
    "attachment_size" INTEGER,
    "attachment_sha256" VARCHAR(64),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "justifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_entries" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "attendance_day_id" UUID,
    "date" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "night_minutes" INTEGER NOT NULL DEFAULT 0,
    "rate_percent" INTEGER,
    "destination" "OvertimeDestination" NOT NULL DEFAULT 'UNDEFINED',
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "overtime_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_bank_transactions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "type" "TimeBankTxType" NOT NULL,
    "origin" "TimeBankTxOrigin" NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "attendance_day_id" UUID,
    "overtime_entry_id" UUID,
    "reverses_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_bank_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "HolidayType" NOT NULL DEFAULT 'NATIONAL',
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imports" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "device_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "file_type" "ImportFileType" NOT NULL,
    "file_sha256" VARCHAR(64) NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "column_mapping" JSONB,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "ignored_rows" INTEGER NOT NULL DEFAULT 0,
    "error_rows" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMPTZ(3),

    CONSTRAINT "imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_items" (
    "id" UUID NOT NULL,
    "import_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "raw_data" JSONB NOT NULL,
    "employee_id" UUID,
    "event_time" TIMESTAMPTZ(3),
    "status" "ImportItemStatus" NOT NULL DEFAULT 'PENDING',
    "errors" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "import_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "user_id" UUID,
    "type" VARCHAR(60) NOT NULL,
    "severity" "NotificationSeverity" NOT NULL DEFAULT 'INFO',
    "title" VARCHAR(160) NOT NULL,
    "message" VARCHAR(1000) NOT NULL,
    "link" VARCHAR(300),
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "company_id" UUID,
    "user_id" UUID,
    "action" VARCHAR(60) NOT NULL,
    "entity" VARCHAR(60) NOT NULL,
    "entity_id" VARCHAR(64),
    "before" JSONB,
    "after" JSONB,
    "justification" TEXT,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(400),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_cnpj_key" ON "companies"("cnpj");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "roles_company_id_code_key" ON "roles"("company_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_company_id_status_idx" ON "users"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE INDEX "login_attempts_email_created_at_idx" ON "login_attempts"("email", "created_at");

-- CreateIndex
CREATE INDEX "login_attempts_ip_address_created_at_idx" ON "login_attempts"("ip_address", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "departments_company_id_name_key" ON "departments"("company_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "positions_company_id_name_key" ON "positions"("company_id", "name");

-- CreateIndex
CREATE INDEX "employees_company_id_status_idx" ON "employees"("company_id", "status");

-- CreateIndex
CREATE INDEX "employees_company_id_department_id_idx" ON "employees"("company_id", "department_id");

-- CreateIndex
CREATE INDEX "employees_company_id_full_name_idx" ON "employees"("company_id", "full_name");

-- CreateIndex
CREATE UNIQUE INDEX "employees_company_id_cpf_key" ON "employees"("company_id", "cpf");

-- CreateIndex
CREATE UNIQUE INDEX "employees_company_id_registration_key" ON "employees"("company_id", "registration");

-- CreateIndex
CREATE UNIQUE INDEX "employees_company_id_external_device_id_key" ON "employees"("company_id", "external_device_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_schedules_company_id_name_key" ON "work_schedules"("company_id", "name");

-- CreateIndex
CREATE INDEX "work_schedule_versions_schedule_id_effective_from_idx" ON "work_schedule_versions"("schedule_id", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "work_schedule_versions_schedule_id_version_key" ON "work_schedule_versions"("schedule_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_days_version_id_day_index_key" ON "schedule_days"("version_id", "day_index");

-- CreateIndex
CREATE INDEX "schedule_assignments_employee_id_effective_from_idx" ON "schedule_assignments"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "schedule_assignments_company_id_schedule_id_idx" ON "schedule_assignments"("company_id", "schedule_id");

-- CreateIndex
CREATE INDEX "devices_company_id_active_idx" ON "devices"("company_id", "active");

-- CreateIndex
CREATE INDEX "device_sync_logs_device_id_started_at_idx" ON "device_sync_logs"("device_id", "started_at");

-- CreateIndex
CREATE INDEX "device_events_device_id_event_time_idx" ON "device_events"("device_id", "event_time");

-- CreateIndex
CREATE INDEX "device_events_employee_id_event_time_idx" ON "device_events"("employee_id", "event_time");

-- CreateIndex
CREATE INDEX "device_events_company_id_processing_status_idx" ON "device_events"("company_id", "processing_status");

-- CreateIndex
CREATE INDEX "device_events_company_id_source_idx" ON "device_events"("company_id", "source");

-- CreateIndex
CREATE UNIQUE INDEX "device_events_company_id_dedup_key_key" ON "device_events"("company_id", "dedup_key");

-- CreateIndex
CREATE UNIQUE INDEX "time_records_device_event_id_key" ON "time_records"("device_event_id");

-- CreateIndex
CREATE INDEX "time_records_employee_id_recorded_at_idx" ON "time_records"("employee_id", "recorded_at");

-- CreateIndex
CREATE INDEX "time_records_company_id_reference_date_idx" ON "time_records"("company_id", "reference_date");

-- CreateIndex
CREATE INDEX "time_records_company_id_origin_idx" ON "time_records"("company_id", "origin");

-- CreateIndex
CREATE INDEX "attendance_days_company_id_date_idx" ON "attendance_days"("company_id", "date");

-- CreateIndex
CREATE INDEX "attendance_days_company_id_status_idx" ON "attendance_days"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_days_employee_id_date_key" ON "attendance_days"("employee_id", "date");

-- CreateIndex
CREATE INDEX "attendance_adjustments_employee_id_date_idx" ON "attendance_adjustments"("employee_id", "date");

-- CreateIndex
CREATE INDEX "attendance_adjustments_company_id_status_idx" ON "attendance_adjustments"("company_id", "status");

-- CreateIndex
CREATE INDEX "absences_company_id_status_idx" ON "absences"("company_id", "status");

-- CreateIndex
CREATE INDEX "absences_employee_id_start_date_idx" ON "absences"("employee_id", "start_date");

-- CreateIndex
CREATE INDEX "absences_company_id_type_idx" ON "absences"("company_id", "type");

-- CreateIndex
CREATE INDEX "justifications_absence_id_idx" ON "justifications"("absence_id");

-- CreateIndex
CREATE INDEX "overtime_entries_company_id_status_idx" ON "overtime_entries"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "overtime_entries_employee_id_date_key" ON "overtime_entries"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "time_bank_transactions_reverses_id_key" ON "time_bank_transactions"("reverses_id");

-- CreateIndex
CREATE INDEX "time_bank_transactions_employee_id_date_idx" ON "time_bank_transactions"("employee_id", "date");

-- CreateIndex
CREATE INDEX "time_bank_transactions_company_id_date_idx" ON "time_bank_transactions"("company_id", "date");

-- CreateIndex
CREATE INDEX "holidays_company_id_date_idx" ON "holidays"("company_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "holidays_company_id_date_name_key" ON "holidays"("company_id", "date", "name");

-- CreateIndex
CREATE INDEX "imports_company_id_created_at_idx" ON "imports"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "import_items_import_id_status_idx" ON "import_items"("import_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "import_items_import_id_row_number_key" ON "import_items"("import_id", "row_number");

-- CreateIndex
CREATE INDEX "notifications_company_id_user_id_read_at_idx" ON "notifications"("company_id", "user_id", "read_at");

-- CreateIndex
CREATE INDEX "audit_logs_company_id_created_at_idx" ON "audit_logs"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_company_id_entity_entity_id_idx" ON "audit_logs"("company_id", "entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_company_id_action_idx" ON "audit_logs"("company_id", "action");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_company_id_key_key" ON "system_settings"("company_id", "key");

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedules" ADD CONSTRAINT "work_schedules_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_versions" ADD CONSTRAINT "work_schedule_versions_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "work_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_days" ADD CONSTRAINT "schedule_days_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "work_schedule_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "work_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_sync_logs" ADD CONSTRAINT "device_sync_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_events" ADD CONSTRAINT "device_events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_events" ADD CONSTRAINT "device_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_events" ADD CONSTRAINT "device_events_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "imports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_events" ADD CONSTRAINT "device_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_records" ADD CONSTRAINT "time_records_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_records" ADD CONSTRAINT "time_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_records" ADD CONSTRAINT "time_records_device_event_id_fkey" FOREIGN KEY ("device_event_id") REFERENCES "device_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_schedule_version_id_fkey" FOREIGN KEY ("schedule_version_id") REFERENCES "work_schedule_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_time_record_id_fkey" FOREIGN KEY ("time_record_id") REFERENCES "time_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absences" ADD CONSTRAINT "absences_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absences" ADD CONSTRAINT "absences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absences" ADD CONSTRAINT "absences_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_absence_id_fkey" FOREIGN KEY ("absence_id") REFERENCES "absences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_entries" ADD CONSTRAINT "overtime_entries_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_entries" ADD CONSTRAINT "overtime_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_entries" ADD CONSTRAINT "overtime_entries_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_transactions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_transactions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_transactions_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_transactions_overtime_entry_id_fkey" FOREIGN KEY ("overtime_entry_id") REFERENCES "overtime_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_transactions_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "time_bank_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imports" ADD CONSTRAINT "imports_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imports" ADD CONSTRAINT "imports_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_import_id_fkey" FOREIGN KEY ("import_id") REFERENCES "imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- WiseTech Point — regras de integridade adicionais (não expressáveis no Prisma)
-- =============================================================================

-- Formatos e faixas válidas -----------------------------------------------------
ALTER TABLE "employees" ADD CONSTRAINT "employees_cpf_digits_chk" CHECK ("cpf" ~ '^[0-9]{11}$');
ALTER TABLE "employees" ADD CONSTRAINT "employees_termination_after_admission_chk"
  CHECK ("termination_date" IS NULL OR "termination_date" >= "admission_date");
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email"));
ALTER TABLE "users" ADD CONSTRAINT "users_failed_login_nonneg_chk" CHECK ("failed_login_count" >= 0);
ALTER TABLE "companies" ADD CONSTRAINT "companies_cnpj_digits_chk" CHECK ("cnpj" IS NULL OR "cnpj" ~ '^[0-9]{14}$');

ALTER TABLE "schedule_days" ADD CONSTRAINT "schedule_days_minutes_range_chk" CHECK (
  ("start_minute" IS NULL OR "start_minute" BETWEEN 0 AND 1439) AND
  ("end_minute" IS NULL OR "end_minute" BETWEEN 0 AND 1439) AND
  ("break_start_minute" IS NULL OR "break_start_minute" BETWEEN 0 AND 1439) AND
  ("break_end_minute" IS NULL OR "break_end_minute" BETWEEN 0 AND 1439) AND
  "expected_minutes" BETWEEN 0 AND 1440 AND "day_index" >= 0
);
ALTER TABLE "work_schedule_versions" ADD CONSTRAINT "wsv_values_chk" CHECK (
  "weekly_minutes" BETWEEN 0 AND 10080 AND
  "tolerance_entry_minutes" BETWEEN 0 AND 120 AND
  "tolerance_exit_minutes" BETWEEN 0 AND 120 AND
  "daily_tolerance_minutes" BETWEEN 0 AND 240 AND
  "min_break_minutes" >= 0 AND
  "night_start_minute" BETWEEN 0 AND 1439 AND "night_end_minute" BETWEEN 0 AND 1439 AND
  ("effective_to" IS NULL OR "effective_to" >= "effective_from") AND
  ("cycle_length_days" IS NULL OR "cycle_length_days" BETWEEN 1 AND 366)
);
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_period_chk"
  CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from");
ALTER TABLE "absences" ADD CONSTRAINT "absences_period_chk" CHECK ("end_date" >= "start_date");
ALTER TABLE "devices" ADD CONSTRAINT "devices_port_chk" CHECK ("port" IS NULL OR "port" BETWEEN 1 AND 65535);
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_nonneg_chk" CHECK (
  "expected_minutes" >= 0 AND "worked_minutes" >= 0 AND "break_minutes" >= 0 AND
  "late_minutes" >= 0 AND "early_leave_minutes" >= 0 AND "overtime_minutes" >= 0 AND
  "night_minutes" >= 0 AND "allowance_minutes" >= 0
);
ALTER TABLE "overtime_entries" ADD CONSTRAINT "overtime_entries_minutes_chk" CHECK ("minutes" > 0 AND "night_minutes" >= 0);
ALTER TABLE "time_bank_transactions" ADD CONSTRAINT "time_bank_tx_minutes_chk" CHECK ("minutes" <> 0);
ALTER TABLE "imports" ADD CONSTRAINT "imports_counts_chk" CHECK (
  "total_rows" >= 0 AND "imported_rows" >= 0 AND "ignored_rows" >= 0 AND "error_rows" >= 0
);
ALTER TABLE "attendance_adjustments" ADD CONSTRAINT "attendance_adjustments_reason_chk" CHECK (length(trim("reason")) >= 5);

-- Imutabilidade da trilha de auditoria ----------------------------------------
CREATE OR REPLACE FUNCTION wtp_forbid_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'WTP_IMMUTABLE: a tabela % não permite %', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_immutable
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION wtp_forbid_change();

CREATE TRIGGER time_bank_tx_immutable
  BEFORE UPDATE OR DELETE ON "time_bank_transactions"
  FOR EACH ROW EXECUTE FUNCTION wtp_forbid_change();

-- Eventos originais: somente os campos de processamento podem mudar ----------
CREATE OR REPLACE FUNCTION wtp_device_events_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'WTP_IMMUTABLE: eventos originais não podem ser excluídos'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."event_time" IS DISTINCT FROM OLD."event_time"
     OR NEW."raw_payload" IS DISTINCT FROM OLD."raw_payload"
     OR NEW."external_event_id" IS DISTINCT FROM OLD."external_event_id"
     OR NEW."external_employee_id" IS DISTINCT FROM OLD."external_employee_id"
     OR NEW."device_id" IS DISTINCT FROM OLD."device_id"
     OR NEW."dedup_key" IS DISTINCT FROM OLD."dedup_key"
     OR NEW."source" IS DISTINCT FROM OLD."source"
     OR NEW."company_id" IS DISTINCT FROM OLD."company_id" THEN
    RAISE EXCEPTION 'WTP_IMMUTABLE: campos de origem do evento não podem ser alterados'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER device_events_guard
  BEFORE UPDATE OR DELETE ON "device_events"
  FOR EACH ROW EXECUTE FUNCTION wtp_device_events_guard();

-- Marcações: horário, colaborador e origem nunca são sobrescritos -------------
CREATE OR REPLACE FUNCTION wtp_time_records_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'WTP_IMMUTABLE: marcações não podem ser excluídas; use um ajuste para desconsiderar'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."recorded_at" IS DISTINCT FROM OLD."recorded_at"
     OR NEW."employee_id" IS DISTINCT FROM OLD."employee_id"
     OR NEW."origin" IS DISTINCT FROM OLD."origin"
     OR NEW."device_event_id" IS DISTINCT FROM OLD."device_event_id"
     OR NEW."company_id" IS DISTINCT FROM OLD."company_id" THEN
    RAISE EXCEPTION 'WTP_IMMUTABLE: marcações registradas não podem ser sobrescritas'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER time_records_guard
  BEFORE UPDATE OR DELETE ON "time_records"
  FOR EACH ROW EXECUTE FUNCTION wtp_time_records_guard();

-- >>> prisma/migrations/20261215190000_session_rotation/migration.sql
-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "previous_token_hash" VARCHAR(64),
ADD COLUMN     "rotated_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "sessions_previous_token_hash_key" ON "sessions"("previous_token_hash");


-- >>> prisma/migrations/20261215191500_session_retired_tokens/migration.sql
-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "retired_token_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[];


-- Busca eficiente por token aposentado (detecção de reuso)
CREATE INDEX "sessions_retired_token_hashes_gin" ON "sessions" USING GIN ("retired_token_hashes");

