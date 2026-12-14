import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull(), // 'student' | 'accommodation_officer' | 'caretaker'
    staffOrRegNumber: text('staff_or_reg_number').unique(),
    passwordHash: text('password_hash'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_users_role').on(table.role),
    index('idx_users_email').on(table.email),
  ],
);

export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    registrationNumber: text('registration_number').notNull().unique(),
    programme: text('programme').notNull(),
    yearOfStudy: integer('year_of_study').notNull(),
    gender: text('gender').notNull(), // 'Male' | 'Female'
    homeSubCounty: text('home_sub_county').notNull(),
    homeLatitude: doublePrecision('home_latitude').notNull(),
    homeLongitude: doublePrecision('home_longitude').notNull(),
    previousResident: boolean('previous_resident').notNull().default(false),
    feesCleared: boolean('fees_cleared').notNull().default(false),
    conductCleared: boolean('conduct_cleared').notNull().default(true),
    phone: text('phone'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_students_year').on(table.yearOfStudy),
    index('idx_students_gender').on(table.gender),
  ],
);

export const caretakers = pgTable('caretakers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  staffNumber: text('staff_number').notNull().unique(),
  officePhone: text('office_phone'),
  shiftSchedule: text('shift_schedule').default('08:00 - 17:00 EAT'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const accommodationOfficers = pgTable('accommodation_officers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  staffNumber: text('staff_number').notNull().unique(),
  title: text('title').notNull().default('Accommodation Officer'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const halls = pgTable(
  'halls',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull().unique(),
    genderPolicy: text('gender_policy').notNull(), // 'Male' | 'Female' | 'Mixed'
    caretakerId: integer('caretaker_id').references(() => caretakers.id, {
      onDelete: 'set null',
    }),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_halls_gender').on(table.genderPolicy),
    index('idx_halls_caretaker').on(table.caretakerId),
  ],
);

export const rooms = pgTable(
  'rooms',
  {
    id: serial('id').primaryKey(),
    hallId: integer('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'cascade' }),
    roomNumber: text('room_number').notNull(),
    floor: integer('floor').notNull().default(1),
    roomType: text('room_type').notNull(), // 'Single' | 'Double' | 'Shared'
    capacity: integer('capacity').notNull(), // 1 | 2 | 4
    serviceStatus: text('service_status').notNull().default('In Service'), // 'In Service' | 'Out of Service'
    conditionRating: text('condition_rating').notNull().default('Good'), // 'Good' | 'Fair' | 'Poor' | 'Damaged'
    assignedGender: text('assigned_gender'), // 'Male' | 'Female' | null
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_rooms_hall_number').on(table.hallId, table.roomNumber),
    index('idx_rooms_status').on(table.serviceStatus),
  ],
);

export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  applicationOpenAt: timestamp('application_open_at').notNull(),
  applicationCloseAt: timestamp('application_close_at').notNull(),
  confirmationWindowHours: integer('confirmation_window_hours').notNull().default(72),
  isPublished: boolean('is_published').notNull().default(false),
  isActive: boolean('is_active').notNull().default(false),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const allocationPolicies = pgTable('allocation_policies', {
  id: serial('id').primaryKey(),
  version: integer('version').notNull(),
  name: text('name').notNull(),
  yearWeight: integer('year_weight').notNull().default(40),
  distanceWeight: integer('distance_weight').notNull().default(30),
  previousResidenceWeight: integer('previous_residence_weight').notNull().default(20),
  clearanceWeight: integer('clearance_weight').notNull().default(10),
  confirmationHours: integer('confirmation_hours').notNull().default(72),
  isActive: boolean('is_active').notNull().default(false),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const applications = pgTable(
  'applications',
  {
    id: serial('id').primaryKey(),
    applicationCode: text('application_code').notNull().unique(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    semesterId: integer('semester_id')
      .notNull()
      .references(() => semesters.id, { onDelete: 'cascade' }),
    preferredHallId: integer('preferred_hall_id')
      .notNull()
      .references(() => halls.id),
    preferredRoomType: text('preferred_room_type').notNull(), // 'Single' | 'Double' | 'Shared'
    preferredRoommateRegNo: text('preferred_roommate_reg_no'),
    distanceKm: doublePrecision('distance_km').notNull(),
    eligibilityStatus: text('eligibility_status').notNull(), // 'Eligible' | 'Ineligible'
    eligibilityNote: text('eligibility_note'),
    status: text('status').notNull().default('Submitted'), // 'Submitted' | 'Ranked' | 'Allocated' | 'Waitlisted' | 'Unsuccessful' | 'Withdrawn'
    computedScore: doublePrecision('computed_score'),
    scoreBreakdownJson: text('score_breakdown_json'),
    policyVersionId: integer('policy_version_id').references(() => allocationPolicies.id),
    tieBreakerSeed: doublePrecision('tie_breaker_seed'),
    submittedAt: timestamp('submitted_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_applications_student_semester').on(table.studentId, table.semesterId),
    index('idx_applications_semester_status').on(table.semesterId, table.status),
  ],
);

export const allocations = pgTable(
  'allocations',
  {
    id: serial('id').primaryKey(),
    allocationCode: text('allocation_code').notNull().unique(),
    applicationId: integer('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    semesterId: integer('semester_id')
      .notNull()
      .references(() => semesters.id, { onDelete: 'cascade' }),
    hallId: integer('hall_id')
      .notNull()
      .references(() => halls.id),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id),
    bedSpace: text('bed_space').notNull(),
    allocationScore: doublePrecision('allocation_score').notNull(),
    status: text('status').notNull(), // 'Reserved' | 'Confirmed' | 'Expired' | 'Declined' | 'Cancelled' | 'Vacated'
    allocatedAt: timestamp('allocated_at').notNull().defaultNow(),
    confirmationDeadline: timestamp('confirmation_deadline').notNull(),
    confirmedAt: timestamp('confirmed_at'),
    vacatedAt: timestamp('vacated_at'),
  },
  (table) => [
    index('idx_allocations_room_sem_status').on(table.roomId, table.semesterId, table.status),
    index('idx_allocations_student_sem').on(table.studentId, table.semesterId),
  ],
);

export const waitingListEntries = pgTable(
  'waiting_list_entries',
  {
    id: serial('id').primaryKey(),
    semesterId: integer('semester_id')
      .notNull()
      .references(() => semesters.id, { onDelete: 'cascade' }),
    applicationId: integer('application_id')
      .notNull()
      .unique()
      .references(() => applications.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    rankPosition: integer('rank_position').notNull(),
    score: doublePrecision('score').notNull(),
    status: text('status').notNull().default('Waiting'), // 'Waiting' | 'Offered' | 'Converted' | 'Expired' | 'Removed'
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_waitlist_sem_status_rank').on(table.semesterId, table.status, table.rankPosition),
  ],
);

export const transferRequests = pgTable(
  'transfer_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    currentAllocationId: integer('current_allocation_id')
      .notNull()
      .references(() => allocations.id, { onDelete: 'cascade' }),
    preferredHallId: integer('preferred_hall_id')
      .notNull()
      .references(() => halls.id),
    preferredRoomType: text('preferred_room_type').notNull(),
    reasonCategory: text('reason_category').notNull().default('General Preference'),
    reason: text('reason').notNull(),
    decision: text('decision').notNull().default('Pending'), // 'Pending' | 'Approved' | 'Declined'
    officerNotes: text('officer_notes'),
    decidedByUserId: integer('decided_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    requestedAt: timestamp('requested_at').notNull().defaultNow(),
    decidedAt: timestamp('decided_at'),
  },
  (table) => [index('idx_transfers_decision').on(table.decision)],
);

export const vacancyRequests = pgTable(
  'vacancy_requests',
  {
    id: serial('id').primaryKey(),
    requestCode: text('request_code').notNull().unique(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    allocationId: integer('allocation_id')
      .notNull()
      .references(() => allocations.id, { onDelete: 'cascade' }),
    requestedVacateDate: text('requested_vacate_date').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('Pending'), // 'Pending' | 'Confirmed' | 'Declined'
    officerNotes: text('officer_notes'),
    verifiedByUserId: integer('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    requestedAt: timestamp('requested_at').notNull().defaultNow(),
    confirmedAt: timestamp('confirmed_at'),
  },
  (table) => [index('idx_vacancies_status').on(table.status)],
);

export const roomConditionInspections = pgTable(
  'room_condition_inspections',
  {
    id: serial('id').primaryKey(),
    inspectionCode: text('inspection_code').notNull().unique(),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    caretakerId: integer('caretaker_id')
      .notNull()
      .references(() => caretakers.id),
    semesterId: integer('semester_id').references(() => semesters.id, {
      onDelete: 'set null',
    }),
    inspectionType: text('inspection_type').notNull(), // 'Pre-Occupation' | 'Vacate' | 'End-of-Semester' | 'Routine'
    conditionRating: text('condition_rating').notNull(), // 'Good' | 'Fair' | 'Poor' | 'Damaged'
    maintenanceStatus: text('maintenance_status').notNull().default('None Required'),
    notes: text('notes').notNull(),
    damageObservations: text('damage_observations'),
    evidenceRef: text('evidence_ref'),
    inspectedAt: timestamp('inspected_at').notNull().defaultNow(),
  },
  (table) => [index('idx_inspections_room').on(table.roomId)],
);

export const damageRecords = pgTable(
  'damage_records',
  {
    id: serial('id').primaryKey(),
    damageCode: text('damage_code').notNull().unique(),
    inspectionId: integer('inspection_id')
      .notNull()
      .references(() => roomConditionInspections.id, { onDelete: 'cascade' }),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    allocationId: integer('allocation_id').references(() => allocations.id, {
      onDelete: 'set null',
    }),
    description: text('description').notNull(),
    severity: text('severity').notNull().default('Minor'), // 'Minor' | 'Moderate' | 'Severe'
    exportedToFinance: boolean('exported_to_finance').notNull().default(false),
    recordedAt: timestamp('recorded_at').notNull().defaultNow(),
  },
  (table) => [index('idx_damage_room').on(table.roomId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_notifications_user').on(table.userId, table.isRead)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    previousValue: text('previous_value'),
    newValue: text('new_value'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_entity_time').on(table.entityType, table.createdAt),
    index('idx_audit_actor').on(table.actorUserId),
  ],
);

export const systemBackups = pgTable('system_backups', {
  id: serial('id').primaryKey(),
  backupCode: text('backup_code').notNull().unique(),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  backupType: text('backup_type').notNull(),
  recordCounts: text('record_counts').notNull(),
  snapshotJson: text('snapshot_json').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const feeReceipts = pgTable(
  'fee_receipts',
  {
    id: serial('id').primaryKey(),
    receiptCode: text('receipt_code').notNull().unique(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    semesterId: integer('semester_id').references(() => semesters.id, {
      onDelete: 'set null',
    }),
    transactionReference: text('transaction_reference').notNull(),
    amountPaid: doublePrecision('amount_paid').notNull(),
    paymentDate: text('payment_date').notNull(),
    paymentChannel: text('payment_channel').notNull(),
    receiptImageRef: text('receipt_image_ref'),
    status: text('status').notNull().default('Under Review'), // 'Under Review' | 'Verified' | 'Rejected'
    remarks: text('remarks'),
    officerNotes: text('officer_notes'),
    verifiedByUserId: integer('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_fee_receipts_student').on(table.studentId),
    index('idx_fee_receipts_status').on(table.status),
    index('idx_fee_receipts_semester').on(table.semesterId),
  ],
);

// Drizzle Relations
export const usersRelations = relations(users, ({ one }) => ({
  studentProfile: one(students, { fields: [users.id], references: [students.userId] }),
  caretakerProfile: one(caretakers, { fields: [users.id], references: [caretakers.userId] }),
  officerProfile: one(accommodationOfficers, {
    fields: [users.id],
    references: [accommodationOfficers.userId],
  }),
}));

export const hallsRelations = relations(halls, ({ one, many }) => ({
  caretaker: one(caretakers, { fields: [halls.caretakerId], references: [caretakers.id] }),
  rooms: many(rooms),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  hall: one(halls, { fields: [rooms.hallId], references: [halls.id] }),
  allocations: many(allocations),
  inspections: many(roomConditionInspections),
}));

export const feeReceiptsRelations = relations(feeReceipts, ({ one }) => ({
  student: one(students, { fields: [feeReceipts.studentId], references: [students.id] }),
  semester: one(semesters, { fields: [feeReceipts.semesterId], references: [semesters.id] }),
  verifiedBy: one(users, { fields: [feeReceipts.verifiedByUserId], references: [users.id] }),
}));
