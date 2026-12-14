CREATE TABLE "accommodation_officers" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"staff_number" text NOT NULL,
	"title" text DEFAULT 'Accommodation Officer' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "accommodation_officers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "accommodation_officers_staff_number_unique" UNIQUE("staff_number")
);
--> statement-breakpoint
CREATE TABLE "allocation_policies" (
	"id" serial PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"name" text NOT NULL,
	"year_weight" integer DEFAULT 40 NOT NULL,
	"distance_weight" integer DEFAULT 30 NOT NULL,
	"previous_residence_weight" integer DEFAULT 20 NOT NULL,
	"clearance_weight" integer DEFAULT 10 NOT NULL,
	"confirmation_hours" integer DEFAULT 72 NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_by_user_id" integer,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "allocations" (
	"id" serial PRIMARY KEY NOT NULL,
	"allocation_code" text NOT NULL,
	"application_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"semester_id" integer NOT NULL,
	"hall_id" integer NOT NULL,
	"room_id" integer NOT NULL,
	"bed_space" text NOT NULL,
	"allocation_score" double precision NOT NULL,
	"status" text NOT NULL,
	"allocated_at" timestamp DEFAULT now() NOT NULL,
	"confirmation_deadline" timestamp NOT NULL,
	"confirmed_at" timestamp,
	"vacated_at" timestamp,
	CONSTRAINT "allocations_allocation_code_unique" UNIQUE("allocation_code")
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_code" text NOT NULL,
	"student_id" integer NOT NULL,
	"semester_id" integer NOT NULL,
	"preferred_hall_id" integer NOT NULL,
	"preferred_room_type" text NOT NULL,
	"preferred_roommate_reg_no" text,
	"distance_km" double precision NOT NULL,
	"eligibility_status" text NOT NULL,
	"eligibility_note" text,
	"status" text DEFAULT 'Submitted' NOT NULL,
	"computed_score" double precision,
	"score_breakdown_json" text,
	"policy_version_id" integer,
	"tie_breaker_seed" double precision,
	"submitted_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "applications_application_code_unique" UNIQUE("application_code")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_user_id" integer,
	"actor_email" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"previous_value" text,
	"new_value" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "caretakers" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"staff_number" text NOT NULL,
	"office_phone" text,
	"shift_schedule" text DEFAULT '08:00 - 17:00 EAT',
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "caretakers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "caretakers_staff_number_unique" UNIQUE("staff_number")
);
--> statement-breakpoint
CREATE TABLE "damage_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"damage_code" text NOT NULL,
	"inspection_id" integer NOT NULL,
	"room_id" integer NOT NULL,
	"allocation_id" integer,
	"description" text NOT NULL,
	"severity" text DEFAULT 'Minor' NOT NULL,
	"exported_to_finance" boolean DEFAULT false NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "damage_records_damage_code_unique" UNIQUE("damage_code")
);
--> statement-breakpoint
CREATE TABLE "fee_receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"receipt_code" text NOT NULL,
	"student_id" integer NOT NULL,
	"semester_id" integer,
	"transaction_reference" text NOT NULL,
	"amount_paid" double precision NOT NULL,
	"payment_date" text NOT NULL,
	"payment_channel" text NOT NULL,
	"receipt_image_ref" text,
	"status" text DEFAULT 'Under Review' NOT NULL,
	"remarks" text,
	"officer_notes" text,
	"verified_by_user_id" integer,
	"verified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "fee_receipts_receipt_code_unique" UNIQUE("receipt_code")
);
--> statement-breakpoint
CREATE TABLE "halls" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"gender_policy" text NOT NULL,
	"caretaker_id" integer,
	"description" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "halls_code_unique" UNIQUE("code"),
	CONSTRAINT "halls_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"category" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_condition_inspections" (
	"id" serial PRIMARY KEY NOT NULL,
	"inspection_code" text NOT NULL,
	"room_id" integer NOT NULL,
	"caretaker_id" integer NOT NULL,
	"semester_id" integer,
	"inspection_type" text NOT NULL,
	"condition_rating" text NOT NULL,
	"maintenance_status" text DEFAULT 'None Required' NOT NULL,
	"notes" text NOT NULL,
	"damage_observations" text,
	"evidence_ref" text,
	"inspected_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "room_condition_inspections_inspection_code_unique" UNIQUE("inspection_code")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"hall_id" integer NOT NULL,
	"room_number" text NOT NULL,
	"floor" integer DEFAULT 1 NOT NULL,
	"room_type" text NOT NULL,
	"capacity" integer NOT NULL,
	"service_status" text DEFAULT 'In Service' NOT NULL,
	"condition_rating" text DEFAULT 'Good' NOT NULL,
	"assigned_gender" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "semesters" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"application_open_at" timestamp NOT NULL,
	"application_close_at" timestamp NOT NULL,
	"confirmation_window_hours" integer DEFAULT 72 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "semesters_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"registration_number" text NOT NULL,
	"programme" text NOT NULL,
	"year_of_study" integer NOT NULL,
	"gender" text NOT NULL,
	"home_sub_county" text NOT NULL,
	"home_latitude" double precision NOT NULL,
	"home_longitude" double precision NOT NULL,
	"previous_resident" boolean DEFAULT false NOT NULL,
	"fees_cleared" boolean DEFAULT false NOT NULL,
	"conduct_cleared" boolean DEFAULT true NOT NULL,
	"phone" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "students_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "students_registration_number_unique" UNIQUE("registration_number")
);
--> statement-breakpoint
CREATE TABLE "system_backups" (
	"id" serial PRIMARY KEY NOT NULL,
	"backup_code" text NOT NULL,
	"created_by_user_id" integer,
	"backup_type" text NOT NULL,
	"record_counts" text NOT NULL,
	"snapshot_json" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "system_backups_backup_code_unique" UNIQUE("backup_code")
);
--> statement-breakpoint
CREATE TABLE "transfer_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_code" text NOT NULL,
	"student_id" integer NOT NULL,
	"current_allocation_id" integer NOT NULL,
	"preferred_hall_id" integer NOT NULL,
	"preferred_room_type" text NOT NULL,
	"reason_category" text DEFAULT 'General Preference' NOT NULL,
	"reason" text NOT NULL,
	"decision" text DEFAULT 'Pending' NOT NULL,
	"officer_notes" text,
	"decided_by_user_id" integer,
	"requested_at" timestamp DEFAULT now() NOT NULL,
	"decided_at" timestamp,
	CONSTRAINT "transfer_requests_request_code_unique" UNIQUE("request_code")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"role" text NOT NULL,
	"staff_or_reg_number" text,
	"password_hash" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid"),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_staff_or_reg_number_unique" UNIQUE("staff_or_reg_number")
);
--> statement-breakpoint
CREATE TABLE "vacancy_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_code" text NOT NULL,
	"student_id" integer NOT NULL,
	"allocation_id" integer NOT NULL,
	"requested_vacate_date" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"officer_notes" text,
	"verified_by_user_id" integer,
	"requested_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	CONSTRAINT "vacancy_requests_request_code_unique" UNIQUE("request_code")
);
--> statement-breakpoint
CREATE TABLE "waiting_list_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"semester_id" integer NOT NULL,
	"application_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"rank_position" integer NOT NULL,
	"score" double precision NOT NULL,
	"status" text DEFAULT 'Waiting' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "waiting_list_entries_application_id_unique" UNIQUE("application_id")
);
--> statement-breakpoint
ALTER TABLE "accommodation_officers" ADD CONSTRAINT "accommodation_officers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocation_policies" ADD CONSTRAINT "allocation_policies_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_hall_id_halls_id_fk" FOREIGN KEY ("hall_id") REFERENCES "public"."halls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_preferred_hall_id_halls_id_fk" FOREIGN KEY ("preferred_hall_id") REFERENCES "public"."halls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_policy_version_id_allocation_policies_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."allocation_policies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caretakers" ADD CONSTRAINT "caretakers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_records" ADD CONSTRAINT "damage_records_inspection_id_room_condition_inspections_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."room_condition_inspections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_records" ADD CONSTRAINT "damage_records_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_records" ADD CONSTRAINT "damage_records_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "halls" ADD CONSTRAINT "halls_caretaker_id_caretakers_id_fk" FOREIGN KEY ("caretaker_id") REFERENCES "public"."caretakers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_condition_inspections" ADD CONSTRAINT "room_condition_inspections_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_condition_inspections" ADD CONSTRAINT "room_condition_inspections_caretaker_id_caretakers_id_fk" FOREIGN KEY ("caretaker_id") REFERENCES "public"."caretakers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_condition_inspections" ADD CONSTRAINT "room_condition_inspections_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_hall_id_halls_id_fk" FOREIGN KEY ("hall_id") REFERENCES "public"."halls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_backups" ADD CONSTRAINT "system_backups_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_current_allocation_id_allocations_id_fk" FOREIGN KEY ("current_allocation_id") REFERENCES "public"."allocations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_preferred_hall_id_halls_id_fk" FOREIGN KEY ("preferred_hall_id") REFERENCES "public"."halls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacancy_requests" ADD CONSTRAINT "vacancy_requests_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacancy_requests" ADD CONSTRAINT "vacancy_requests_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacancy_requests" ADD CONSTRAINT "vacancy_requests_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_list_entries" ADD CONSTRAINT "waiting_list_entries_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_list_entries" ADD CONSTRAINT "waiting_list_entries_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_list_entries" ADD CONSTRAINT "waiting_list_entries_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_allocations_room_sem_status" ON "allocations" USING btree ("room_id","semester_id","status");--> statement-breakpoint
CREATE INDEX "idx_allocations_student_sem" ON "allocations" USING btree ("student_id","semester_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_applications_student_semester" ON "applications" USING btree ("student_id","semester_id");--> statement-breakpoint
CREATE INDEX "idx_applications_semester_status" ON "applications" USING btree ("semester_id","status");--> statement-breakpoint
CREATE INDEX "idx_audit_entity_time" ON "audit_logs" USING btree ("entity_type","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_actor" ON "audit_logs" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "idx_damage_room" ON "damage_records" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "idx_fee_receipts_student" ON "fee_receipts" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "idx_fee_receipts_status" ON "fee_receipts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_fee_receipts_semester" ON "fee_receipts" USING btree ("semester_id");--> statement-breakpoint
CREATE INDEX "idx_halls_gender" ON "halls" USING btree ("gender_policy");--> statement-breakpoint
CREATE INDEX "idx_halls_caretaker" ON "halls" USING btree ("caretaker_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user" ON "notifications" USING btree ("user_id","is_read");--> statement-breakpoint
CREATE INDEX "idx_inspections_room" ON "room_condition_inspections" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rooms_hall_number" ON "rooms" USING btree ("hall_id","room_number");--> statement-breakpoint
CREATE INDEX "idx_rooms_status" ON "rooms" USING btree ("service_status");--> statement-breakpoint
CREATE INDEX "idx_students_year" ON "students" USING btree ("year_of_study");--> statement-breakpoint
CREATE INDEX "idx_students_gender" ON "students" USING btree ("gender");--> statement-breakpoint
CREATE INDEX "idx_transfers_decision" ON "transfer_requests" USING btree ("decision");--> statement-breakpoint
CREATE INDEX "idx_users_role" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_vacancies_status" ON "vacancy_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_waitlist_sem_status_rank" ON "waiting_list_entries" USING btree ("semester_id","status","rank_position");