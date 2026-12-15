-- AlterEnum
ALTER TYPE "AbsenceType" ADD VALUE 'ABSENCE';



-- Uma ocorrência automática por colaborador/dia/tipo
CREATE UNIQUE INDEX "absences_system_unique" ON "absences" ("employee_id", "start_date", "type") WHERE "origin" = 'SYSTEM';
