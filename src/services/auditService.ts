import { desc, eq, lt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  allocationPolicies,
  allocations,
  applications,
  auditLogs,
  caretakers,
  damageRecords,
  halls,
  notifications,
  roomConditionInspections,
  rooms,
  semesters,
  students,
  systemBackups,
  transferRequests,
  vacancyRequests,
  waitingListEntries,
} from '../db/schema.ts';

export interface AuditActor {
  userId: number | null;
  email: string;
  role: string;
}

export async function recordAuditLog(params: {
  actor: AuditActor;
  action: string;
  entityType: string;
  entityId: string | number;
  previousValue?: unknown;
  newValue?: unknown;
}) {
  await db.insert(auditLogs).values({
    actorUserId: params.actor.userId,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: params.action,
    entityType: params.entityType,
    entityId: String(params.entityId),
    previousValue:
      params.previousValue !== undefined ? JSON.stringify(params.previousValue) : null,
    newValue: params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
  });
}

export async function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  category: 'Application' | 'Allocation' | 'Deadline' | 'Transfer' | 'Vacancy' | 'Inspection';
}) {
  await db.insert(notifications).values({
    userId: params.userId,
    title: params.title,
    message: params.message,
    category: params.category,
  });
}

export async function createSystemBackup(actor: AuditActor, backupType: 'Scheduled Daily' | 'Manual Snapshot') {
  const [
    allHalls,
    allRooms,
    allSemesters,
    allPolicies,
    allStudents,
    allCaretakers,
    allApplications,
    allAllocations,
    allWaitlist,
    allTransfers,
    allVacancies,
    allInspections,
    allDamages,
  ] = await Promise.all([
    db.select().from(halls),
    db.select().from(rooms),
    db.select().from(semesters),
    db.select().from(allocationPolicies),
    db.select().from(students),
    db.select().from(caretakers),
    db.select().from(applications),
    db.select().from(allocations),
    db.select().from(waitingListEntries),
    db.select().from(transferRequests),
    db.select().from(vacancyRequests),
    db.select().from(roomConditionInspections),
    db.select().from(damageRecords),
  ]);

  const counts = {
    halls: allHalls.length,
    rooms: allRooms.length,
    semesters: allSemesters.length,
    students: allStudents.length,
    applications: allApplications.length,
    allocations: allAllocations.length,
    waitingList: allWaitlist.length,
    transfers: allTransfers.length,
    vacancies: allVacancies.length,
    inspections: allInspections.length,
    damages: allDamages.length,
  };

  const snapshot = {
    generatedAt: new Date().toISOString(),
    counts,
    data: {
      halls: allHalls,
      rooms: allRooms,
      semesters: allSemesters,
      policies: allPolicies,
      applications: allApplications,
      allocations: allAllocations,
      waitingList: allWaitlist,
      transfers: allTransfers,
      vacancies: allVacancies,
      inspections: allInspections,
      damages: allDamages,
    },
  };

  const backupCode = `BKP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const [inserted] = await db
    .insert(systemBackups)
    .values({
      backupCode,
      createdByUserId: actor.userId,
      backupType,
      recordCounts: JSON.stringify(counts),
      snapshotJson: JSON.stringify(snapshot),
    })
    .returning();

  await recordAuditLog({
    actor,
    action: 'SYSTEM_BACKUP_CREATED',
    entityType: 'system_backups',
    entityId: backupCode,
    newValue: counts,
  });

  return inserted;
}

export async function archiveRecordsOlderThanFiveYears(actor: AuditActor) {
  const fiveYearsAgo = new Date();
  fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);

  const expiredSemesters = await db
    .select()
    .from(semesters)
    .where(lt(semesters.applicationCloseAt, fiveYearsAgo));

  const archivedCodes: string[] = [];
  for (const sem of expiredSemesters) {
    if (!sem.archivedAt) {
      await db
        .update(semesters)
        .set({ archivedAt: new Date(), isActive: false })
        .where(eq(semesters.id, sem.id));
      archivedCodes.push(sem.code);
    }
  }

  const deletedAuditRows = await db
    .delete(auditLogs)
    .where(lt(auditLogs.createdAt, fiveYearsAgo))
    .returning();

  await recordAuditLog({
    actor,
    action: 'RETENTION_POLICY_EXECUTED',
    entityType: 'retention',
    entityId: '5-academic-years',
    newValue: {
      cutoffDate: fiveYearsAgo.toISOString(),
      archivedSemesters: archivedCodes,
      purgedAuditLogCount: deletedAuditRows.length,
    },
  });

  return {
    cutoffDate: fiveYearsAgo.toISOString(),
    archivedSemesters: archivedCodes,
    purgedAuditLogCount: deletedAuditRows.length,
  };
}

export async function listRecentBackups() {
  return db
    .select({
      id: systemBackups.id,
      backupCode: systemBackups.backupCode,
      backupType: systemBackups.backupType,
      recordCounts: systemBackups.recordCounts,
      createdAt: systemBackups.createdAt,
    })
    .from(systemBackups)
    .orderBy(desc(systemBackups.createdAt))
    .limit(15);
}
