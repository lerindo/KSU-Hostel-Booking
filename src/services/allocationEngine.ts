import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  allocationPolicies,
  allocations,
  applications,
  halls,
  rooms,
  semesters,
  students,
  users,
  waitingListEntries,
} from '../db/schema.ts';
import { createNotification, recordAuditLog, type AuditActor } from './auditService.ts';
import type { Gender, HallGenderPolicy, RoomType } from '../domain/models.ts';

export interface ScoreBreakdown {
  yearScore: number;
  distanceScore: number;
  previousResidenceScore: number;
  clearanceScore: number;
  totalScore: number;
  policyVersion: number;
}

export function computeApplicationScore(params: {
  yearOfStudy: number;
  distanceKm: number;
  previousResident: boolean;
  feesCleared: boolean;
  conductCleared: boolean;
  policy: {
    version: number;
    yearWeight: number;
    distanceWeight: number;
    previousResidenceWeight: number;
    clearanceWeight: number;
  };
}): ScoreBreakdown {
  const yearRatio = Math.min(Math.max(params.yearOfStudy, 1), 4) / 4;
  const distanceRatio = Math.min(Math.max(params.distanceKm, 0) / 450, 1);
  const residenceRatio = params.previousResident ? 0 : 1;
  const clearanceRatio = params.feesCleared && params.conductCleared ? 1 : 0;

  const yearScore = Math.round(yearRatio * params.policy.yearWeight * 100) / 100;
  const distanceScore = Math.round(distanceRatio * params.policy.distanceWeight * 100) / 100;
  const previousResidenceScore =
    Math.round(residenceRatio * params.policy.previousResidenceWeight * 100) / 100;
  const clearanceScore = Math.round(clearanceRatio * params.policy.clearanceWeight * 100) / 100;

  const totalScore =
    Math.round((yearScore + distanceScore + previousResidenceScore + clearanceScore) * 100) / 100;

  return {
    yearScore,
    distanceScore,
    previousResidenceScore,
    clearanceScore,
    totalScore,
    policyVersion: params.policy.version,
  };
}

export async function getActivePolicy() {
  const [active] = await db
    .select()
    .from(allocationPolicies)
    .where(eq(allocationPolicies.isActive, true))
    .orderBy(desc(allocationPolicies.version))
    .limit(1);
  if (active) return active;

  const [latest] = await db
    .select()
    .from(allocationPolicies)
    .orderBy(desc(allocationPolicies.version))
    .limit(1);
  return latest ?? null;
}

export async function previewRankedApplications(semesterId: number) {
  const policy = await getActivePolicy();
  if (!policy) throw new Error('No allocation policy configured.');

  const rows = await db
    .select({
      application: applications,
      student: students,
      user: users,
      preferredHall: halls,
    })
    .from(applications)
    .innerJoin(students, eq(applications.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(halls, eq(applications.preferredHallId, halls.id))
    .where(eq(applications.semesterId, semesterId))
    .orderBy(asc(applications.submittedAt));

  const ranked = rows.map((row) => {
    const eligible = row.student.feesCleared && row.student.conductCleared;
    const breakdown = computeApplicationScore({
      yearOfStudy: row.student.yearOfStudy,
      distanceKm: row.application.distanceKm,
      previousResident: row.student.previousResident,
      feesCleared: row.student.feesCleared,
      conductCleared: row.student.conductCleared,
      policy,
    });

    return {
      applicationId: row.application.id,
      applicationCode: row.application.applicationCode,
      studentId: row.student.id,
      userId: row.user.id,
      registrationNumber: row.student.registrationNumber,
      studentName: row.user.fullName,
      gender: row.student.gender as Gender,
      programme: row.student.programme,
      yearOfStudy: row.student.yearOfStudy,
      homeSubCounty: row.student.homeSubCounty,
      distanceKm: row.application.distanceKm,
      previousResident: row.student.previousResident,
      feesCleared: row.student.feesCleared,
      conductCleared: row.student.conductCleared,
      eligible,
      eligibilityNote: !row.student.feesCleared
        ? 'Fees clearance hold'
        : !row.student.conductCleared
          ? 'Disciplinary conduct hold'
          : 'Cleared',
      preferredHallId: row.application.preferredHallId,
      preferredHallName: row.preferredHall.name,
      preferredRoomType: row.application.preferredRoomType as RoomType,
      preferredRoommateRegNo: row.application.preferredRoommateRegNo,
      status: row.application.status,
      submittedAt: row.application.submittedAt,
      tieBreakerSeed: row.application.tieBreakerSeed ?? 0,
      breakdown,
    };
  });

  ranked.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.breakdown.totalScore !== a.breakdown.totalScore) {
      return b.breakdown.totalScore - a.breakdown.totalScore;
    }
    const timeDiff = a.submittedAt.getTime() - b.submittedAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.tieBreakerSeed - a.tieBreakerSeed;
  });

  return { policy, ranked };
}

function nextBedLabel(occupiedLabels: string[], capacity: number): string {
  const letters = ['Bed A', 'Bed B', 'Bed C', 'Bed D'];
  for (let i = 0; i < capacity; i++) {
    const label = letters[i] ?? `Bed ${i + 1}`;
    if (!occupiedLabels.includes(label)) return label;
  }
  return `Bed ${occupiedLabels.length + 1}`;
}

export async function expireOverdueAllocations(actor: AuditActor) {
  const now = new Date();
  const overdue = await db
    .select({
      allocation: allocations,
      student: students,
      user: users,
    })
    .from(allocations)
    .innerJoin(students, eq(allocations.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(eq(allocations.status, 'Reserved'));

  const expiredIds: string[] = [];
  for (const row of overdue) {
    if (row.allocation.confirmationDeadline.getTime() < now.getTime()) {
      await db
        .update(allocations)
        .set({ status: 'Expired' })
        .where(eq(allocations.id, row.allocation.id));

      await db
        .update(applications)
        .set({ status: 'Unsuccessful', updatedAt: now })
        .where(eq(applications.id, row.allocation.applicationId));

      await recalculateRoomGender(row.allocation.roomId, row.allocation.semesterId);

      await recordAuditLog({
        actor,
        action: 'ALLOCATION_EXPIRED',
        entityType: 'allocations',
        entityId: row.allocation.allocationCode,
        previousValue: { status: 'Reserved' },
        newValue: { status: 'Expired', reason: 'Confirmation deadline exceeded' },
      });

      await createNotification({
        userId: row.user.id,
        title: 'Accommodation Offer Expired',
        message: `Your reserved bed (${row.allocation.allocationCode}) expired after the confirmation deadline elapsed. The bed space has been released to the waiting list.`,
        category: 'Deadline',
      });

      expiredIds.push(row.allocation.allocationCode);

      // Cascade offer to highest-ranked matching waiting-list student
      await offerReleasedBedToWaitlist(row.allocation.roomId, row.allocation.semesterId, actor);
    }
  }

  return expiredIds;
}

export async function recalculateRoomGender(roomId: number, semesterId: number) {
  const active = await db
    .select({
      studentGender: students.gender,
    })
    .from(allocations)
    .innerJoin(students, eq(allocations.studentId, students.id))
    .where(
      and(
        eq(allocations.roomId, roomId),
        eq(allocations.semesterId, semesterId),
        inArray(allocations.status, ['Reserved', 'Confirmed']),
      ),
    );

  const nextGender = active[0]?.studentGender ?? null;
  await db
    .update(rooms)
    .set({ assignedGender: nextGender, updatedAt: new Date() })
    .where(eq(rooms.id, roomId));
}

export async function offerReleasedBedToWaitlist(
  roomId: number,
  semesterId: number,
  actor: AuditActor,
) {
  const [roomRow] = await db
    .select({ room: rooms, hall: halls })
    .from(rooms)
    .innerJoin(halls, eq(rooms.hallId, halls.id))
    .where(eq(rooms.id, roomId));

  if (!roomRow || roomRow.room.serviceStatus !== 'In Service') return null;

  const activeInRoom = await db
    .select()
    .from(allocations)
    .where(
      and(
        eq(allocations.roomId, roomId),
        eq(allocations.semesterId, semesterId),
        inArray(allocations.status, ['Reserved', 'Confirmed']),
      ),
    );

  if (activeInRoom.length >= roomRow.room.capacity) return null;

  const [semester] = await db.select().from(semesters).where(eq(semesters.id, semesterId));
  const policy = await getActivePolicy();
  const confirmHours = semester?.confirmationWindowHours ?? policy?.confirmationHours ?? 72;

  const waitlistRows = await db
    .select({
      entry: waitingListEntries,
      application: applications,
      student: students,
      user: users,
    })
    .from(waitingListEntries)
    .innerJoin(applications, eq(waitingListEntries.applicationId, applications.id))
    .innerJoin(students, eq(waitingListEntries.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(
      and(
        eq(waitingListEntries.semesterId, semesterId),
        eq(waitingListEntries.status, 'Waiting'),
      ),
    )
    .orderBy(asc(waitingListEntries.rankPosition));

  for (const candidate of waitlistRows) {
    if (!candidate.student.feesCleared || !candidate.student.conductCleared) continue;

    const hallPolicy = roomRow.hall.genderPolicy as HallGenderPolicy;
    const studentGender = candidate.student.gender as Gender;
    if (hallPolicy !== 'Mixed' && hallPolicy !== studentGender) continue;
    if (
      hallPolicy === 'Mixed' &&
      roomRow.room.assignedGender &&
      roomRow.room.assignedGender !== studentGender
    ) {
      continue;
    }

    // Match preferences or accept if same gender policy & room available
    const prefersThisHall = candidate.application.preferredHallId === roomRow.hall.id;
    const prefersThisType = candidate.application.preferredRoomType === roomRow.room.roomType;
    if (!prefersThisHall && !prefersThisType) {
      // Allow fallback if no strict hall/type match exists among higher-ranked waiting students?
      // Rule: "Offer released bed spaces to the highest-ranked eligible student whose preferences and hall policy match."
      continue;
    }

    const bedSpace = nextBedLabel(
      activeInRoom.map((a) => a.bedSpace),
      roomRow.room.capacity,
    );
    const deadline = new Date(Date.now() + confirmHours * 60 * 60 * 1000);
    const allocationCode = `ALLOC-${semester?.code?.slice(0, 4) ?? '2026'}-${Math.floor(1000 + Math.random() * 9000)}`;

    const [created] = await db
      .insert(allocations)
      .values({
        allocationCode,
        applicationId: candidate.application.id,
        studentId: candidate.student.id,
        semesterId,
        hallId: roomRow.hall.id,
        roomId: roomRow.room.id,
        bedSpace,
        allocationScore: candidate.entry.score,
        status: 'Reserved',
        confirmationDeadline: deadline,
      })
      .returning();

    await db
      .update(waitingListEntries)
      .set({ status: 'Offered', updatedAt: new Date() })
      .where(eq(waitingListEntries.id, candidate.entry.id));

    await db
      .update(applications)
      .set({ status: 'Allocated', updatedAt: new Date() })
      .where(eq(applications.id, candidate.application.id));

    await recalculateRoomGender(roomRow.room.id, semesterId);

    await recordAuditLog({
      actor,
      action: 'WAITLIST_BED_OFFERED',
      entityType: 'allocations',
      entityId: allocationCode,
      newValue: {
        studentReg: candidate.student.registrationNumber,
        hall: roomRow.hall.name,
        room: roomRow.room.roomNumber,
        bedSpace,
        fromWaitlistRank: candidate.entry.rankPosition,
      },
    });

    await createNotification({
      userId: candidate.user.id,
      title: 'Waiting-List Room Offer Issued',
      message: `A bed space in ${roomRow.hall.name} (Room ${roomRow.room.roomNumber}, ${bedSpace}) has been offered to you from the waiting list. Please confirm within ${confirmHours} hours.`,
      category: 'Allocation',
    });

    return created;
  }

  return null;
}

export async function executeAllocationRun(semesterId: number, actor: AuditActor) {
  await expireOverdueAllocations(actor);

  const [semester] = await db.select().from(semesters).where(eq(semesters.id, semesterId));
  if (!semester) throw new Error('Semester not found.');

  const { policy, ranked } = await previewRankedApplications(semesterId);
  const confirmHours = semester.confirmationWindowHours || policy.confirmationHours || 72;

  // Check if any exact score + timestamp ties exist and assign audited random tie-breaker seeds
  for (let i = 0; i < ranked.length - 1; i++) {
    const a = ranked[i];
    const b = ranked[i + 1];
    if (
      a.eligible &&
      b.eligible &&
      a.breakdown.totalScore === b.breakdown.totalScore &&
      a.submittedAt.getTime() === b.submittedAt.getTime() &&
      (!a.tieBreakerSeed || !b.tieBreakerSeed)
    ) {
      const seedA = crypto.randomInt(100000, 999999) / 1000000;
      const seedB = crypto.randomInt(100000, 999999) / 1000000;
      a.tieBreakerSeed = seedA;
      b.tieBreakerSeed = seedB;
      await db
        .update(applications)
        .set({ tieBreakerSeed: seedA })
        .where(eq(applications.id, a.applicationId));
      await db
        .update(applications)
        .set({ tieBreakerSeed: seedB })
        .where(eq(applications.id, b.applicationId));

      await recordAuditLog({
        actor,
        action: 'ALLOCATION_TIE_BREAKER_RANDOM_DRAW',
        entityType: 'applications',
        entityId: `${a.applicationCode},${b.applicationCode}`,
        newValue: {
          [a.applicationCode]: seedA,
          [b.applicationCode]: seedB,
        },
      });
    }
  }

  // Re-sort after any tie-breaker seeds
  ranked.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.breakdown.totalScore !== a.breakdown.totalScore) {
      return b.breakdown.totalScore - a.breakdown.totalScore;
    }
    const timeDiff = a.submittedAt.getTime() - b.submittedAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.tieBreakerSeed - a.tieBreakerSeed;
  });

  // Load all halls, rooms, and active allocations for this semester
  const allHalls = await db.select().from(halls);
  const hallById = new Map(allHalls.map((h) => [h.id, h]));
  const allRooms = await db.select().from(rooms).orderBy(asc(rooms.hallId), asc(rooms.roomNumber));
  const activeAllocations = await db
    .select()
    .from(allocations)
    .where(
      and(
        eq(allocations.semesterId, semesterId),
        inArray(allocations.status, ['Reserved', 'Confirmed']),
      ),
    );

  const occupiedByRoom = new Map<number, string[]>();
  const roomGenderMap = new Map<number, Gender | null>();
  const allocatedStudentIds = new Set<number>();

  for (const r of allRooms) {
    occupiedByRoom.set(r.id, []);
    roomGenderMap.set(r.id, (r.assignedGender as Gender | null) ?? null);
  }
  for (const alloc of activeAllocations) {
    allocatedStudentIds.add(alloc.studentId);
    const list = occupiedByRoom.get(alloc.roomId) ?? [];
    list.push(alloc.bedSpace);
    occupiedByRoom.set(alloc.roomId, list);
  }

  // Update room genders from active allocations
  for (const r of allRooms) {
    if ((occupiedByRoom.get(r.id)?.length ?? 0) === 0) {
      roomGenderMap.set(r.id, null);
    }
  }

  // Build lookup by registration number for mutual roommate requests
  const byRegNo = new Map(ranked.map((item) => [item.registrationNumber.toUpperCase(), item]));

  let allocatedCount = 0;
  let waitlistedCount = 0;
  let ineligibleCount = 0;
  let waitlistRank = 1;

  // Clear old waiting list entries for fresh ranking of unallocated eligible applicants
  await db.delete(waitingListEntries).where(eq(waitingListEntries.semesterId, semesterId));

  const findRoomForCandidate = (
    gender: Gender,
    preferredHallId: number,
    preferredRoomType: RoomType,
    bedsNeeded: number,
  ) => {
    const canFit = (r: typeof rooms.$inferSelect) => {
      if (r.serviceStatus !== 'In Service') return false;
      const hall = hallById.get(r.hallId);
      if (!hall) return false;
      const policyGender = hall.genderPolicy as HallGenderPolicy;
      if (policyGender !== 'Mixed' && policyGender !== gender) return false;
      const currentRoomGender = roomGenderMap.get(r.id);
      if (policyGender === 'Mixed' && currentRoomGender && currentRoomGender !== gender) {
        return false;
      }
      const occupied = occupiedByRoom.get(r.id)?.length ?? 0;
      return r.capacity - occupied >= bedsNeeded;
    };

    // Priority 1: Preferred hall + Preferred room type
    let match = allRooms.find(
      (r) => r.hallId === preferredHallId && r.roomType === preferredRoomType && canFit(r),
    );
    if (match) return match;

    // Priority 2: Preferred hall + any compatible room type
    match = allRooms.find((r) => r.hallId === preferredHallId && canFit(r));
    if (match) return match;

    // Priority 3: Any compatible hall + Preferred room type
    match = allRooms.find((r) => r.roomType === preferredRoomType && canFit(r));
    if (match) return match;

    // Priority 4: Any compatible room
    return allRooms.find((r) => canFit(r)) ?? null;
  };

  const assignBed = async (
    candidate: (typeof ranked)[number],
    roomRow: typeof rooms.$inferSelect,
    note?: string,
  ) => {
    const occupied = occupiedByRoom.get(roomRow.id) ?? [];
    const bedSpace = nextBedLabel(occupied, roomRow.capacity);
    occupied.push(bedSpace);
    occupiedByRoom.set(roomRow.id, occupied);
    roomGenderMap.set(roomRow.id, candidate.gender);
    allocatedStudentIds.add(candidate.studentId);

    await db
      .update(rooms)
      .set({ assignedGender: candidate.gender, updatedAt: new Date() })
      .where(eq(rooms.id, roomRow.id));

    const deadline = new Date(Date.now() + confirmHours * 60 * 60 * 1000);
    const allocationCode = `ALLOC-${semester.code.slice(0, 4)}-${String(candidate.applicationId).padStart(3, '0')}${Math.floor(10 + Math.random() * 89)}`;

    await db.insert(allocations).values({
      allocationCode,
      applicationId: candidate.applicationId,
      studentId: candidate.studentId,
      semesterId,
      hallId: roomRow.hallId,
      roomId: roomRow.id,
      bedSpace,
      allocationScore: candidate.breakdown.totalScore,
      status: 'Reserved',
      confirmationDeadline: deadline,
    });

    await db
      .update(applications)
      .set({
        status: 'Allocated',
        computedScore: candidate.breakdown.totalScore,
        scoreBreakdownJson: JSON.stringify(candidate.breakdown),
        policyVersionId: policy.id,
        updatedAt: new Date(),
      })
      .where(eq(applications.id, candidate.applicationId));

    const hallName = hallById.get(roomRow.hallId)?.name ?? 'Assigned Hall';
    await createNotification({
      userId: candidate.userId,
      title: 'Hostel Bed Space Reserved',
      message: `You have been allocated ${hallName}, Room ${roomRow.roomNumber} (${bedSpace}). Score: ${candidate.breakdown.totalScore}%.${note ? ` ${note}` : ''} Please confirm within ${confirmHours} hours.`,
      category: 'Allocation',
    });

    allocatedCount++;
  };

  for (const candidate of ranked) {
    // Persist computed score even for non-allocated or ineligible applications
    await db
      .update(applications)
      .set({
        computedScore: candidate.breakdown.totalScore,
        scoreBreakdownJson: JSON.stringify(candidate.breakdown),
        policyVersionId: policy.id,
        eligibilityStatus: candidate.eligible ? 'Eligible' : 'Ineligible',
        eligibilityNote: candidate.eligibilityNote,
        updatedAt: new Date(),
      })
      .where(eq(applications.id, candidate.applicationId));

    if (!candidate.eligible) {
      await db
        .update(applications)
        .set({ status: 'Unsuccessful' })
        .where(eq(applications.id, candidate.applicationId));
      ineligibleCount++;
      continue;
    }

    if (allocatedStudentIds.has(candidate.studentId)) {
      continue;
    }

    // Check mutual roommate request
    let pairedPartner: (typeof ranked)[number] | null = null;
    if (candidate.preferredRoommateRegNo) {
      const partner = byRegNo.get(candidate.preferredRoommateRegNo.trim().toUpperCase());
      if (
        partner &&
        partner.studentId !== candidate.studentId &&
        partner.eligible &&
        !allocatedStudentIds.has(partner.studentId) &&
        partner.gender === candidate.gender &&
        partner.preferredRoommateRegNo?.trim().toUpperCase() ===
          candidate.registrationNumber.toUpperCase()
      ) {
        pairedPartner = partner;
      }
    }

    if (pairedPartner) {
      const targetType =
        candidate.preferredRoomType === 'Single' ? 'Double' : candidate.preferredRoomType;
      const roomForPair = findRoomForCandidate(
        candidate.gender,
        candidate.preferredHallId,
        targetType,
        2,
      );
      if (roomForPair) {
        await assignBed(candidate, roomForPair, 'Mutual roommate preference honoured.');
        await assignBed(pairedPartner, roomForPair, 'Mutual roommate preference honoured.');
        continue;
      }
    }

    const roomForOne = findRoomForCandidate(
      candidate.gender,
      candidate.preferredHallId,
      candidate.preferredRoomType,
      1,
    );

    if (roomForOne) {
      await assignBed(candidate, roomForOne);
    } else {
      // Place on ordered waiting list
      await db.insert(waitingListEntries).values({
        semesterId,
        applicationId: candidate.applicationId,
        studentId: candidate.studentId,
        rankPosition: waitlistRank++,
        score: candidate.breakdown.totalScore,
        status: 'Waiting',
      });
      await db
        .update(applications)
        .set({ status: 'Waitlisted', updatedAt: new Date() })
        .where(eq(applications.id, candidate.applicationId));
      await createNotification({
        userId: candidate.userId,
        title: 'Placed on Accommodation Waiting List',
        message: `All matching beds are currently occupied. You are ranked #${waitlistRank - 1} on the waiting list with score ${candidate.breakdown.totalScore}%.`,
        category: 'Application',
      });
      waitlistedCount++;
    }
  }

  await recordAuditLog({
    actor,
    action: 'ALLOCATION_RUN_EXECUTED',
    entityType: 'semesters',
    entityId: semester.code,
    newValue: {
      policyVersion: policy.version,
      allocatedCount,
      waitlistedCount,
      ineligibleCount,
    },
  });

  return {
    semesterCode: semester.code,
    policyVersion: policy.version,
    allocatedCount,
    waitlistedCount,
    ineligibleCount,
  };
}
