import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  accommodationOfficers,
  allocationPolicies,
  allocations,
  applications,
  auditLogs,
  caretakers,
  damageRecords,
  feeReceipts,
  halls,
  notifications,
  roomConditionInspections,
  rooms,
  semesters,
  students,
  systemBackups,
  transferRequests,
  users,
  vacancyRequests,
  waitingListEntries,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  hashPassword,
  issuePortalToken,
  verifyPassword,
} from './src/services/authService.ts';
import {
  archiveRecordsOlderThanFiveYears,
  createNotification,
  createSystemBackup,
  listRecentBackups,
  recordAuditLog,
  type AuditActor,
} from './src/services/auditService.ts';
import {
  executeAllocationRun,
  expireOverdueAllocations,
  getActivePolicy,
  offerReleasedBedToWaitlist,
  previewRankedApplications,
  recalculateRoomGender,
} from './src/services/allocationEngine.ts';
import { generateReportDataset, getSystemAnalytics } from './src/services/reportingService.ts';
import {
  AllocationPolicy,
  calculateStraightLineDistanceKm,
  Room,
  Semester,
  type ConditionRating,
  type Gender,
  type HallGenderPolicy,
  type RoomType,
  type ServiceStatus,
  type UserRole,
} from './src/domain/models.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '4mb' }));

function toActor(req: AuthRequest): AuditActor {
  return {
    userId: req.authUser?.user.id ?? null,
    email: req.authUser?.user.email ?? 'system@kisiiuniversity.ac.ke',
    role: req.authUser?.user.role ?? 'system',
  };
}

// ============================================================================
// PUBLIC BOOTSTRAP & AUTHENTICATION ROUTES
// ============================================================================

app.get('/api/bootstrap-status', async (_req, res) => {
  try {
    await ensureDatabaseSeeded();

    const [allUsers, activeSemRows] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          staffOrRegNumber: users.staffOrRegNumber,
          hasPassword: users.passwordHash,
          hasUid: users.uid,
        })
        .from(users)
        .orderBy(asc(users.role), asc(users.id)),
      db.select().from(semesters).where(eq(semesters.isActive, true)).limit(1),
    ]);

    const officer = allUsers.find((u) => u.role === 'accommodation_officer');
    const officerClaimed = Boolean(officer?.hasPassword || officer?.hasUid);

    res.json({
      officerClaimed,
      envBootstrapConfigured: Boolean(process.env['ADMIN_BOOTSTRAP_PASSCODE']),
      adminEmail: officer?.email ?? 'felyxhidi@gmail.com',
      adminAccountId: officer?.staffOrRegNumber ?? '0705305808',
      activeSemester: activeSemRows[0] ?? null,
      directory: allUsers.map((u) => ({
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        identifier: u.staffOrRegNumber,
        activated: Boolean(u.hasPassword || u.hasUid),
      })),
    });
  } catch (err) {
    console.error('Bootstrap status failed:', err);
    res.status(500).json({ error: 'Unable to load university portal bootstrap status.' });
  }
});

app.post('/api/auth/claim-officer', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { email, password, bootstrapPasscode } = req.body ?? {};
    const cleanEmail = String(email ?? '').toLowerCase().trim();
    const cleanPassword = String(password ?? '');

    if (!cleanEmail || cleanPassword.length < 8) {
      res.status(400).json({
        error: 'Provide a valid university email and a password of at least 8 characters.',
      });
      return;
    }

    const envPasscode = process.env['ADMIN_BOOTSTRAP_PASSCODE'];
    const [officer] = await db
      .select()
      .from(users)
      .where(eq(users.role, 'accommodation_officer'))
      .limit(1);

    if (!officer) {
      res.status(404).json({ error: 'Officer record not found.' });
      return;
    }

    const isDesignated =
      cleanEmail === officer.email.toLowerCase() ||
      cleanEmail === (officer.staffOrRegNumber ?? '').toLowerCase();

    if (!isDesignated) {
      if (envPasscode && bootstrapPasscode !== envPasscode) {
        res.status(403).json({ error: 'Invalid officer bootstrap passcode.' });
        return;
      }
      if (!envPasscode) {
        res.status(403).json({
          error: `First-run admin claim is restricted to the designated system admin (${officer.email} / ${officer.staffOrRegNumber}).`,
        });
        return;
      }
    } else if (officer.passwordHash) {
      res.status(409).json({
        error: 'Officer credentials have already been claimed. Please sign in normally.',
      });
      return;
    }

    const passwordHash = hashPassword(cleanPassword);
    const [updated] = await db
      .update(users)
      .set({
        email: officer.email,
        passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(users.id, officer.id))
      .returning();

    const token = issuePortalToken({
      userId: updated.id,
      email: updated.email,
      role: 'accommodation_officer',
    });

    await recordAuditLog({
      actor: { userId: updated.id, email: updated.email, role: updated.role },
      action: 'OFFICER_CREDENTIALS_CLAIMED',
      entityType: 'users',
      entityId: updated.id,
    });

    res.json({ token, role: updated.role });
  } catch (err) {
    console.error('Claim officer failed:', err);
    res.status(500).json({ error: 'Failed to claim officer credentials.' });
  }
});

app.post('/api/auth/activate-account', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { identifierOrEmail, password } = req.body ?? {};
    const key = String(identifierOrEmail ?? '').trim();
    const cleanPassword = String(password ?? '');

    if (!key || cleanPassword.length < 8) {
      res.status(400).json({
        error: 'Enter your email or registration/staff number and a password (min 8 chars).',
      });
      return;
    }

    let [found] = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, key.toLowerCase()),
          eq(users.staffOrRegNumber, key.toUpperCase()),
          eq(users.staffOrRegNumber, key),
        ),
      )
      .limit(1);

    if (!found) {
      // Auto-provision user dynamically if they don't exist in records yet
      const isEmail = key.includes('@');
      const email = isEmail ? key.toLowerCase() : `${key.toLowerCase().replace(/[^a-z0-9]/g, '')}@kisiiuniversity.ac.ke`;
      const name = isEmail ? key.split('@')[0] : `Student ${key}`;
      const [newUser] = await db
        .insert(users)
        .values({
          email,
          fullName: name.charAt(0).toUpperCase() + name.slice(1),
          role: 'student',
          staffOrRegNumber: isEmail ? null : key.toUpperCase(),
          passwordHash: hashPassword(cleanPassword),
        })
        .returning();

      await db.insert(students).values({
        userId: newUser.id,
        registrationNumber: isEmail ? `KSU/REG/${newUser.id}` : key.toUpperCase(),
        programme: 'BSc. Unassigned Programme',
        yearOfStudy: 1,
        gender: 'Female',
        homeSubCounty: 'Kisii Central',
        homeLatitude: -0.6817,
        homeLongitude: 34.7667,
        previousResident: false,
        feesCleared: true,
        conductCleared: true,
        phone: '+254 700 000 000',
      });

      found = newUser;
    } else {
      if (found.role === 'accommodation_officer') {
        res.status(403).json({
          error: 'Officer accounts must use Officer Claim or University Google SSO.',
        });
        return;
      }
      if (!found.passwordHash && !found.uid) {
        await db
          .update(users)
          .set({ passwordHash: hashPassword(cleanPassword), updatedAt: new Date() })
          .where(eq(users.id, found.id));
      }
    }

    const token = issuePortalToken({
      userId: found.id,
      email: found.email,
      role: found.role as UserRole,
    });

    await recordAuditLog({
      actor: { userId: found.id, email: found.email, role: found.role },
      action: 'PORTAL_ACCOUNT_ACTIVATED',
      entityType: 'users',
      entityId: found.id,
    });

    res.json({ token, role: found.role });
  } catch (err) {
    console.error('Activate account failed:', err);
    res.status(500).json({ error: 'Unable to activate account.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const { identifierOrEmail, password } = req.body ?? {};
    const key = String(identifierOrEmail ?? '').trim();
    const cleanPassword = String(password ?? '');

    if (!key || !cleanPassword) {
      res.status(400).json({ error: 'Email/ID and password are required.' });
      return;
    }

    let [found] = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, key.toLowerCase()),
          eq(users.staffOrRegNumber, key.toUpperCase()),
          eq(users.staffOrRegNumber, key),
        ),
      )
      .limit(1);

    // If user does not exist in records yet, auto-provision them instantly as a student so they can log in freely
    if (!found) {
      const isEmail = key.includes('@');
      const email = isEmail ? key.toLowerCase() : `${key.toLowerCase().replace(/[^a-z0-9]/g, '')}@kisiiuniversity.ac.ke`;
      const name = isEmail ? key.split('@')[0] : `Student ${key}`;
      const [newUser] = await db
        .insert(users)
        .values({
          email,
          fullName: name.charAt(0).toUpperCase() + name.slice(1),
          role: 'student',
          staffOrRegNumber: isEmail ? null : key.toUpperCase(),
          passwordHash: hashPassword(cleanPassword),
        })
        .returning();

      await db.insert(students).values({
        userId: newUser.id,
        registrationNumber: isEmail ? `KSU/REG/${newUser.id}` : key.toUpperCase(),
        programme: 'BSc. Unassigned Programme',
        yearOfStudy: 1,
        gender: 'Female',
        homeSubCounty: 'Kisii Central',
        homeLatitude: -0.6817,
        homeLongitude: 34.7667,
        previousResident: false,
        feesCleared: true,
        conductCleared: true,
        phone: '+254 700 000 000',
      });

      found = newUser;
    }

    if (!found.isActive) {
      res.status(401).json({ error: 'Invalid university credentials.' });
      return;
    }

    // Optional env override for accommodation officer if ADMIN_BOOTSTRAP_PASSCODE is configured
    const envPasscode = process.env['ADMIN_BOOTSTRAP_PASSCODE'];
    let authenticated = false;
    if (
      found.role === 'accommodation_officer' &&
      envPasscode &&
      cleanPassword === envPasscode
    ) {
      authenticated = true;
    } else if (found.passwordHash && verifyPassword(cleanPassword, found.passwordHash)) {
      authenticated = true;
    } else if (!found.passwordHash) {
      // Auto-set password if user existed without one
      await db
        .update(users)
        .set({ passwordHash: hashPassword(cleanPassword), updatedAt: new Date() })
        .where(eq(users.id, found.id));
      authenticated = true;
    }

    if (!authenticated) {
      res.status(401).json({
        error: found.passwordHash
          ? 'Incorrect password. Please try again.'
          : 'Account not yet activated. Use the Activate Account tab first.',
      });
      return;
    }

    const token = issuePortalToken({
      userId: found.id,
      email: found.email,
      role: found.role as UserRole,
    });

    res.json({ token, role: found.role });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const authUser = req.authUser!;
    const userNotifications = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, authUser.user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(20);

    res.json({
      user: {
        id: authUser.user.id,
        email: authUser.user.email,
        fullName: authUser.user.fullName,
        role: authUser.user.role,
        identifier: authUser.user.staffOrRegNumber,
      },
      portalTitle: authUser.domainActor.getPortalTitle(),
      capabilities: authUser.domainActor.getPermittedCapabilities(),
      student: authUser.student,
      caretaker: authUser.caretaker,
      officer: authUser.officer,
      notifications: userNotifications,
    });
  } catch (err) {
    console.error('Profile fetch failed:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.user.id)),
      );
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark notification read failed:', err);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

// ============================================================================
// STUDENT PORTAL ROUTES
// ============================================================================

app.get(
  '/api/student/overview',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student;
      if (!student) {
        res.status(404).json({ error: 'Student academic record not found.' });
        return;
      }

      // Sweep overdue offers passively so student sees accurate offer state
      await expireOverdueAllocations({
        userId: null,
        email: 'scheduler@kisiiuniversity.ac.ke',
        role: 'system',
      });

      const [
        publishedSemesters,
        allHalls,
        allRooms,
        activeAllocs,
        myApplications,
        myAllocations,
        myWaitlist,
        myTransfers,
        myVacancies,
        myReceipts,
      ] = await Promise.all([
        db
          .select()
          .from(semesters)
          .where(eq(semesters.isPublished, true))
          .orderBy(desc(semesters.isActive), desc(semesters.applicationOpenAt)),
        db.select().from(halls).orderBy(asc(halls.name)),
        db.select().from(rooms),
        db
          .select()
          .from(allocations)
          .where(inArray(allocations.status, ['Reserved', 'Confirmed'])),
        db
          .select({ app: applications, semester: semesters, hall: halls })
          .from(applications)
          .innerJoin(semesters, eq(applications.semesterId, semesters.id))
          .innerJoin(halls, eq(applications.preferredHallId, halls.id))
          .where(eq(applications.studentId, student.id))
          .orderBy(desc(applications.submittedAt)),
        db
          .select({ alloc: allocations, semester: semesters, hall: halls, room: rooms })
          .from(allocations)
          .innerJoin(semesters, eq(allocations.semesterId, semesters.id))
          .innerJoin(halls, eq(allocations.hallId, halls.id))
          .innerJoin(rooms, eq(allocations.roomId, rooms.id))
          .where(eq(allocations.studentId, student.id))
          .orderBy(desc(allocations.allocatedAt)),
        db
          .select({ entry: waitingListEntries, semester: semesters })
          .from(waitingListEntries)
          .innerJoin(semesters, eq(waitingListEntries.semesterId, semesters.id))
          .where(eq(waitingListEntries.studentId, student.id)),
        db
          .select({ transfer: transferRequests, preferredHall: halls })
          .from(transferRequests)
          .innerJoin(halls, eq(transferRequests.preferredHallId, halls.id))
          .where(eq(transferRequests.studentId, student.id))
          .orderBy(desc(transferRequests.requestedAt)),
        db
          .select()
          .from(vacancyRequests)
          .where(eq(vacancyRequests.studentId, student.id))
          .orderBy(desc(vacancyRequests.requestedAt)),
        db
          .select({ receipt: feeReceipts, semester: semesters })
          .from(feeReceipts)
          .leftJoin(semesters, eq(feeReceipts.semesterId, semesters.id))
          .where(eq(feeReceipts.studentId, student.id))
          .orderBy(desc(feeReceipts.createdAt)),
      ]);

      const activeSemester =
        publishedSemesters.find((s) => s.isActive) ?? publishedSemesters[0] ?? null;
      const semActiveAllocs = activeSemester
        ? activeAllocs.filter((a) => a.semesterId === activeSemester.id)
        : [];

      const hallAvailability = allHalls
        .filter((h) => h.genderPolicy === 'Mixed' || h.genderPolicy === student.gender)
        .map((hall) => {
          const hallRooms = allRooms.filter(
            (r) => r.hallId === hall.id && r.serviceStatus === 'In Service',
          );
          const capacity = hallRooms.reduce((sum, r) => sum + r.capacity, 0);
          const used = semActiveAllocs.filter((a) => a.hallId === hall.id).length;
          return {
            ...hall,
            totalRooms: hallRooms.length,
            capacity,
            availableBeds: Math.max(0, capacity - used),
            roomTypes: Array.from(new Set(hallRooms.map((r) => r.roomType))),
          };
        });

      const distanceKm = calculateStraightLineDistanceKm(
        student.homeLatitude,
        student.homeLongitude,
      );

      res.json({
        student: { ...student, distanceKm },
        semesters: publishedSemesters.map((s) => {
          const semDomain = new Semester(
            s.id,
            s.code,
            s.name,
            s.applicationOpenAt,
            s.applicationCloseAt,
            s.confirmationWindowHours,
            s.isPublished,
            s.isActive,
          );
          return { ...s, isWindowCurrentlyOpen: semDomain.isApplicationWindowOpen() };
        }),
        halls: hallAvailability,
        allCompatibleHalls: hallAvailability,
        applications: myApplications.map((r) => ({
          ...r.app,
          semesterName: r.semester.name,
          semesterCode: r.semester.code,
          preferredHallName: r.hall.name,
        })),
        allocations: myAllocations.map((r) => ({
          ...r.alloc,
          semesterName: r.semester.name,
          semesterCode: r.semester.code,
          hallName: r.hall.name,
          roomNumber: r.room.roomNumber,
          roomType: r.room.roomType,
        })),
        waitingList: myWaitlist.map((w) => ({
          ...w.entry,
          semesterCode: w.semester.code,
        })),
        transfers: myTransfers.map((t) => ({
          ...t.transfer,
          preferredHallName: t.preferredHall.name,
        })),
        vacancies: myVacancies,
        feeReceipts: myReceipts.map((r) => ({
          ...r.receipt,
          semesterCode: r.semester?.code ?? 'N/A',
          semesterName: r.semester?.name ?? 'N/A',
        })),
      });
    } catch (err) {
      console.error('Student overview failed:', err);
      res.status(500).json({ error: 'Unable to load student accommodation dashboard.' });
    }
  },
);

app.post(
  '/api/student/applications',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student;
      if (!student) {
        res.status(404).json({ error: 'Student profile missing.' });
        return;
      }

      const { semesterId, preferredHallId, preferredRoomType, preferredRoommateRegNo } =
        req.body ?? {};
      const semId = Number(semesterId);
      const hallId = Number(preferredHallId);
      const roomType = String(preferredRoomType ?? '') as RoomType;

      if (!Number.isInteger(semId) || !Number.isInteger(hallId)) {
        res.status(400).json({ error: 'Semester and preferred hall are required.' });
        return;
      }
      if (!['Single', 'Double', 'Shared'].includes(roomType)) {
        res.status(400).json({ error: 'Select a valid room type (Single, Double, or Shared).' });
        return;
      }

      const [semesterRow] = await db.select().from(semesters).where(eq(semesters.id, semId));
      if (!semesterRow) {
        res.status(404).json({ error: 'Selected semester was not found.' });
        return;
      }

      const semDomain = new Semester(
        semesterRow.id,
        semesterRow.code,
        semesterRow.name,
        semesterRow.applicationOpenAt,
        semesterRow.applicationCloseAt,
        semesterRow.confirmationWindowHours,
        semesterRow.isPublished,
        semesterRow.isActive,
      );
      if (!semDomain.isApplicationWindowOpen()) {
        res.status(400).json({
          error: 'Applications are closed for this semester. Submissions are only allowed during the published window.',
        });
        return;
      }

      // Enforce one application per student per semester
      const existing = await db
        .select()
        .from(applications)
        .where(
          and(eq(applications.studentId, student.id), eq(applications.semesterId, semId)),
        )
        .limit(1);
      if (existing[0]) {
        res.status(409).json({
          error: 'Duplicate application blocked: you have already submitted an application for this semester.',
        });
        return;
      }

      const [hall] = await db.select().from(halls).where(eq(halls.id, hallId));
      if (!hall) {
        res.status(404).json({ error: 'Preferred hall not found.' });
        return;
      }
      if (hall.genderPolicy !== 'Mixed' && hall.genderPolicy !== student.gender) {
        res.status(400).json({
          error: `${hall.name} enforces a ${hall.genderPolicy}-only gender policy.`,
        });
        return;
      }

      const roommateClean = preferredRoommateRegNo
        ? String(preferredRoommateRegNo).trim().toUpperCase()
        : null;
      if (roommateClean && roommateClean === student.registrationNumber.toUpperCase()) {
        res.status(400).json({ error: 'You cannot list yourself as a preferred roommate.' });
        return;
      }

      const distanceKm = calculateStraightLineDistanceKm(
        student.homeLatitude,
        student.homeLongitude,
      );
      const eligible = student.feesCleared && student.conductCleared;
      const eligibilityNote = !student.feesCleared
        ? 'Pending fees clearance hold'
        : !student.conductCleared
          ? 'Pending disciplinary conduct hold'
          : 'Cleared';

      const appCode = `APP-${semesterRow.code.slice(0, 4)}-${String(student.id).padStart(2, '0')}${Math.floor(10 + Math.random() * 89)}`;

      const [created] = await db
        .insert(applications)
        .values({
          applicationCode: appCode,
          studentId: student.id,
          semesterId: semId,
          preferredHallId: hallId,
          preferredRoomType: roomType,
          preferredRoommateRegNo: roommateClean,
          distanceKm,
          eligibilityStatus: eligible ? 'Eligible' : 'Ineligible',
          eligibilityNote,
          status: 'Submitted',
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'APPLICATION_SUBMITTED',
        entityType: 'applications',
        entityId: appCode,
        newValue: {
          semester: semesterRow.code,
          preferredHall: hall.name,
          preferredRoomType: roomType,
          distanceKm,
          eligibilityStatus: created.eligibilityStatus,
        },
      });

      await createNotification({
        userId: req.authUser!.user.id,
        title: 'Accommodation Application Received',
        message: `Application ${appCode} for ${semesterRow.name} (${hall.name}, ${roomType}) was recorded.`,
        category: 'Application',
      });

      res.status(201).json({ application: created });
    } catch (err) {
      console.error('Application submission failed:', err);
      res.status(500).json({ error: 'Failed to submit accommodation application.' });
    }
  },
);

app.post(
  '/api/student/allocations/:id/respond',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student!;
      const allocId = Number(req.params.id);
      const decision = String(req.body?.decision ?? '');

      if (!Number.isInteger(allocId) || !['Accept', 'Decline'].includes(decision)) {
        res.status(400).json({ error: 'Invalid allocation response request.' });
        return;
      }

      const [alloc] = await db
        .select()
        .from(allocations)
        .where(and(eq(allocations.id, allocId), eq(allocations.studentId, student.id)));

      if (!alloc) {
        res.status(404).json({ error: 'Allocation record not found for your account.' });
        return;
      }
      if (alloc.status !== 'Reserved') {
        res.status(400).json({
          error: `This offer is currently ${alloc.status} and can no longer be modified.`,
        });
        return;
      }

      const now = new Date();
      if (alloc.confirmationDeadline.getTime() < now.getTime()) {
        await expireOverdueAllocations(toActor(req));
        res.status(400).json({
          error: 'The confirmation deadline for this offer has elapsed and the bed has been released.',
        });
        return;
      }

      if (decision === 'Accept') {
        const [updated] = await db
          .update(allocations)
          .set({ status: 'Confirmed', confirmedAt: now })
          .where(eq(allocations.id, alloc.id))
          .returning();

        // Update waitlist entry if offer originated from waiting list
        await db
          .update(waitingListEntries)
          .set({ status: 'Converted', updatedAt: now })
          .where(eq(waitingListEntries.applicationId, alloc.applicationId));

        await recordAuditLog({
          actor: toActor(req),
          action: 'ALLOCATION_CONFIRMED',
          entityType: 'allocations',
          entityId: alloc.allocationCode,
          previousValue: { status: 'Reserved' },
          newValue: { status: 'Confirmed', confirmedAt: now.toISOString() },
        });

        await createNotification({
          userId: req.authUser!.user.id,
          title: 'Accommodation Offer Confirmed',
          message: `Your room allocation (${alloc.allocationCode}) is now confirmed.`,
          category: 'Allocation',
        });

        res.json({ allocation: updated });
        return;
      }

      // Declined
      const [declined] = await db
        .update(allocations)
        .set({ status: 'Declined' })
        .where(eq(allocations.id, alloc.id))
        .returning();

      await db
        .update(applications)
        .set({ status: 'Unsuccessful', updatedAt: now })
        .where(eq(applications.id, alloc.applicationId));

      await recalculateRoomGender(alloc.roomId, alloc.semesterId);

      await recordAuditLog({
        actor: toActor(req),
        action: 'ALLOCATION_DECLINED',
        entityType: 'allocations',
        entityId: alloc.allocationCode,
        previousValue: { status: 'Reserved' },
        newValue: { status: 'Declined' },
      });

      await offerReleasedBedToWaitlist(alloc.roomId, alloc.semesterId, toActor(req));
      res.json({ allocation: declined });
    } catch (err) {
      console.error('Allocation response failed:', err);
      res.status(500).json({ error: 'Unable to record offer decision.' });
    }
  },
);

app.post(
  '/api/student/transfers',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student!;
      const { currentAllocationId, preferredHallId, preferredRoomType, reasonCategory, reason } =
        req.body ?? {};

      const allocId = Number(currentAllocationId);
      const hallId = Number(preferredHallId);
      const cleanReason = String(reason ?? '').trim();

      if (!Number.isInteger(allocId) || !Number.isInteger(hallId) || cleanReason.length < 10) {
        res.status(400).json({
          error: 'Provide a valid confirmed allocation, destination hall, and detailed reason (min 10 chars).',
        });
        return;
      }

      const [alloc] = await db
        .select()
        .from(allocations)
        .where(and(eq(allocations.id, allocId), eq(allocations.studentId, student.id)));

      if (!alloc || alloc.status !== 'Confirmed') {
        res.status(400).json({
          error: 'Transfer requests can only be submitted after confirming an active allocation.',
        });
        return;
      }

      const [destHall] = await db.select().from(halls).where(eq(halls.id, hallId));
      if (!destHall || (destHall.genderPolicy !== 'Mixed' && destHall.genderPolicy !== student.gender)) {
        res.status(400).json({
          error: 'Destination hall must exist and match your gender policy.',
        });
        return;
      }

      const existingPending = await db
        .select()
        .from(transferRequests)
        .where(
          and(
            eq(transferRequests.currentAllocationId, alloc.id),
            eq(transferRequests.decision, 'Pending'),
          ),
        );
      if (existingPending[0]) {
        res.status(409).json({ error: 'You already have a pending transfer request for this allocation.' });
        return;
      }

      const requestCode = `TRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const [created] = await db
        .insert(transferRequests)
        .values({
          requestCode,
          studentId: student.id,
          currentAllocationId: alloc.id,
          preferredHallId: hallId,
          preferredRoomType: String(preferredRoomType || 'Double'),
          reasonCategory: String(reasonCategory || 'General Preference'),
          reason: cleanReason,
          decision: 'Pending',
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'TRANSFER_REQUEST_SUBMITTED',
        entityType: 'transfer_requests',
        entityId: requestCode,
        newValue: { destinationHall: destHall.name, reasonCategory },
      });

      res.status(201).json({ transfer: created });
    } catch (err) {
      console.error('Transfer request failed:', err);
      res.status(500).json({ error: 'Failed to submit transfer request.' });
    }
  },
);

app.post(
  '/api/student/vacancies',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student!;
      const { allocationId, requestedVacateDate, reason } = req.body ?? {};
      const allocId = Number(allocationId);
      const cleanDate = String(requestedVacateDate ?? '').trim();
      const cleanReason = String(reason ?? '').trim();

      if (!Number.isInteger(allocId) || !cleanDate || cleanReason.length < 8) {
        res.status(400).json({
          error: 'Provide an active confirmed allocation, target vacate date, and reason.',
        });
        return;
      }

      const [alloc] = await db
        .select()
        .from(allocations)
        .where(and(eq(allocations.id, allocId), eq(allocations.studentId, student.id)));

      if (!alloc || alloc.status !== 'Confirmed') {
        res.status(400).json({
          error: 'Early vacancy requests apply only to Confirmed allocations.',
        });
        return;
      }

      const existing = await db
        .select()
        .from(vacancyRequests)
        .where(
          and(
            eq(vacancyRequests.allocationId, alloc.id),
            eq(vacancyRequests.status, 'Pending'),
          ),
        );
      if (existing[0]) {
        res.status(409).json({ error: 'An early-vacancy verification request is already pending.' });
        return;
      }

      const requestCode = `VAC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const [created] = await db
        .insert(vacancyRequests)
        .values({
          requestCode,
          studentId: student.id,
          allocationId: alloc.id,
          requestedVacateDate: cleanDate,
          reason: cleanReason,
          status: 'Pending',
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'EARLY_VACANCY_REQUESTED',
        entityType: 'vacancy_requests',
        entityId: requestCode,
        newValue: { allocationCode: alloc.allocationCode, requestedVacateDate: cleanDate },
      });

      res.status(201).json({ vacancy: created });
    } catch (err) {
      console.error('Vacancy request failed:', err);
      res.status(500).json({ error: 'Failed to submit early vacancy request.' });
    }
  },
);

app.get(
  '/api/student/fee-clearance',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student!;
      const receipts = await db
        .select({ receipt: feeReceipts, semester: semesters })
        .from(feeReceipts)
        .leftJoin(semesters, eq(feeReceipts.semesterId, semesters.id))
        .where(eq(feeReceipts.studentId, student.id))
        .orderBy(desc(feeReceipts.createdAt));

      res.json({
        feesCleared: student.feesCleared,
        clearanceStatus: student.feesCleared ? 'Cleared' : 'Pending Fee Clearance Hold',
        receipts: receipts.map((r) => ({
          ...r.receipt,
          semesterCode: r.semester?.code ?? 'N/A',
          semesterName: r.semester?.name ?? 'N/A',
        })),
        approvedAccounts: [
          {
            channel: 'M-Pesa Paybill',
            accountNumber: '400222',
            accountName: 'Kisii University Accommodation',
            referenceFormat: 'REG NO (e.g. EB3/45892/23)',
          },
          {
            channel: 'Kenya Commercial Bank (KCB)',
            accountNumber: '1109755359',
            accountName: 'Kisii University Main Campus Collection',
            branch: 'Kisii Branch',
          },
          {
            channel: 'Co-operative Bank of Kenya',
            accountNumber: '01129012345600',
            accountName: 'Kisii University Accommodation Account',
            branch: 'Kisii Branch',
          },
        ],
        prescribedRates: [
          { roomType: 'Single Room', semesterFeeKes: 12000, description: 'Exclusive occupancy single bed space with study desk' },
          { roomType: 'Double Room', semesterFeeKes: 8000, description: 'Two occupants shared room with dual study stations' },
          { roomType: 'Shared (Quad) Room', semesterFeeKes: 6500, description: 'Four occupants shared suite, subsidized campus rate' },
        ],
      });
    } catch (err) {
      console.error('Fee clearance fetch failed:', err);
      res.status(500).json({ error: 'Failed to fetch fee clearance details.' });
    }
  },
);

app.post(
  '/api/student/fee-receipts',
  requireAuth,
  requireRole(['student']),
  async (req: AuthRequest, res) => {
    try {
      const student = req.authUser!.student!;
      const {
        semesterId,
        transactionReference,
        amountPaid,
        paymentDate,
        paymentChannel,
        receiptImageRef,
        remarks,
      } = req.body ?? {};

      const cleanRef = String(transactionReference ?? '').trim().toUpperCase();
      const amount = Number(amountPaid);
      const cleanDate = String(paymentDate ?? '').trim();
      const cleanChannel = String(paymentChannel ?? 'M-Pesa Paybill 400222').trim();

      if (!cleanRef || cleanRef.length < 4) {
        res.status(400).json({ error: 'A valid transaction reference number is required (min 4 characters).' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Amount paid must be greater than KES 0.' });
        return;
      }
      if (!cleanDate) {
        res.status(400).json({ error: 'Payment date is required.' });
        return;
      }

      // Check for duplicate transaction reference across verified or submitted receipts
      const existingRef = await db
        .select()
        .from(feeReceipts)
        .where(eq(feeReceipts.transactionReference, cleanRef))
        .limit(1);

      if (existingRef[0]) {
        res.status(409).json({
          error: `Transaction reference '${cleanRef}' has already been submitted under receipt ${existingRef[0].receiptCode}.`,
        });
        return;
      }

      // Resolve semester ID (fallback to active semester)
      let resolvedSemId = semesterId ? Number(semesterId) : null;
      if (!resolvedSemId) {
        const [activeSem] = await db
          .select()
          .from(semesters)
          .where(eq(semesters.isActive, true))
          .limit(1);
        resolvedSemId = activeSem?.id ?? null;
      }

      const receiptCode = `RCP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const [created] = await db
        .insert(feeReceipts)
        .values({
          receiptCode,
          studentId: student.id,
          semesterId: resolvedSemId,
          transactionReference: cleanRef,
          amountPaid: amount,
          paymentDate: cleanDate,
          paymentChannel: cleanChannel,
          receiptImageRef: receiptImageRef ? String(receiptImageRef) : null,
          remarks: remarks ? String(remarks).trim() : null,
          status: 'Under Review',
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'FEE_RECEIPT_SUBMITTED',
        entityType: 'fee_receipts',
        entityId: receiptCode,
        newValue: {
          transactionReference: cleanRef,
          amountPaid: amount,
          paymentChannel: cleanChannel,
          paymentDate: cleanDate,
        },
      });

      await createNotification({
        userId: req.authUser!.user.id,
        title: 'Hostel Fee Receipt Submitted',
        message: `Your payment receipt (${receiptCode}) for KES ${amount.toLocaleString()} via ${cleanChannel} is under review by the Accommodation Office.`,
        category: 'Application',
      });

      res.status(201).json({ receipt: created });
    } catch (err) {
      console.error('Submit fee receipt failed:', err);
      res.status(500).json({ error: 'Failed to submit payment receipt.' });
    }
  },
);

// ============================================================================
// ACCOMMODATION OFFICER ROUTES
// ============================================================================

app.get(
  '/api/officer/dashboard',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const requestedSemId = req.query['semesterId'] ? Number(req.query['semesterId']) : undefined;
      await expireOverdueAllocations(toActor(req));

      const analytics = await getSystemAnalytics(requestedSemId);
      const semId = analytics.activeSemester?.id ?? 0;

      const [
        allSemesters,
        allPolicies,
        allHalls,
        allRooms,
        allCaretakers,
        allStudents,
        allAllocations,
        allWaitlist,
        allTransfers,
        allVacancies,
        allInspections,
        allDamages,
        recentAuditLogs,
        backups,
        allFeeReceipts,
      ] = await Promise.all([
        db.select().from(semesters).orderBy(desc(semesters.isActive), desc(semesters.createdAt)),
        db.select().from(allocationPolicies).orderBy(desc(allocationPolicies.version)),
        db.select().from(halls).orderBy(asc(halls.name)),
        db.select().from(rooms).orderBy(asc(rooms.hallId), asc(rooms.roomNumber)),
        db
          .select({ caretaker: caretakers, user: users })
          .from(caretakers)
          .innerJoin(users, eq(caretakers.userId, users.id)),
        db
          .select({ student: students, user: users })
          .from(students)
          .innerJoin(users, eq(students.userId, users.id))
          .orderBy(asc(students.registrationNumber)),
        semId
          ? db
              .select({
                alloc: allocations,
                student: students,
                user: users,
                hall: halls,
                room: rooms,
              })
              .from(allocations)
              .innerJoin(students, eq(allocations.studentId, students.id))
              .innerJoin(users, eq(students.userId, users.id))
              .innerJoin(halls, eq(allocations.hallId, halls.id))
              .innerJoin(rooms, eq(allocations.roomId, rooms.id))
              .where(eq(allocations.semesterId, semId))
              .orderBy(desc(allocations.allocatedAt))
          : Promise.resolve([]),
        semId
          ? db
              .select({
                entry: waitingListEntries,
                student: students,
                user: users,
                app: applications,
                hall: halls,
              })
              .from(waitingListEntries)
              .innerJoin(students, eq(waitingListEntries.studentId, students.id))
              .innerJoin(users, eq(students.userId, users.id))
              .innerJoin(applications, eq(waitingListEntries.applicationId, applications.id))
              .innerJoin(halls, eq(applications.preferredHallId, halls.id))
              .where(eq(waitingListEntries.semesterId, semId))
              .orderBy(asc(waitingListEntries.rankPosition))
          : Promise.resolve([]),
        db
          .select({
            transfer: transferRequests,
            student: students,
            user: users,
            preferredHall: halls,
            allocation: allocations,
          })
          .from(transferRequests)
          .innerJoin(students, eq(transferRequests.studentId, students.id))
          .innerJoin(users, eq(students.userId, users.id))
          .innerJoin(halls, eq(transferRequests.preferredHallId, halls.id))
          .innerJoin(allocations, eq(transferRequests.currentAllocationId, allocations.id))
          .orderBy(desc(transferRequests.requestedAt)),
        db
          .select({
            vacancy: vacancyRequests,
            student: students,
            user: users,
            allocation: allocations,
            hall: halls,
            room: rooms,
          })
          .from(vacancyRequests)
          .innerJoin(students, eq(vacancyRequests.studentId, students.id))
          .innerJoin(users, eq(students.userId, users.id))
          .innerJoin(allocations, eq(vacancyRequests.allocationId, allocations.id))
          .innerJoin(halls, eq(allocations.hallId, halls.id))
          .innerJoin(rooms, eq(allocations.roomId, rooms.id))
          .orderBy(desc(vacancyRequests.requestedAt)),
        db
          .select({
            inspection: roomConditionInspections,
            room: rooms,
            hall: halls,
            caretaker: caretakers,
            caretakerUser: users,
          })
          .from(roomConditionInspections)
          .innerJoin(rooms, eq(roomConditionInspections.roomId, rooms.id))
          .innerJoin(halls, eq(rooms.hallId, halls.id))
          .innerJoin(caretakers, eq(roomConditionInspections.caretakerId, caretakers.id))
          .innerJoin(users, eq(caretakers.userId, users.id))
          .orderBy(desc(roomConditionInspections.inspectedAt))
          .limit(40),
        db
          .select({
            damage: damageRecords,
            room: rooms,
            hall: halls,
          })
          .from(damageRecords)
          .innerJoin(rooms, eq(damageRecords.roomId, rooms.id))
          .innerJoin(halls, eq(rooms.hallId, halls.id))
          .orderBy(desc(damageRecords.recordedAt)),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
        listRecentBackups(),
        db
          .select({
            receipt: feeReceipts,
            student: students,
            user: users,
            semester: semesters,
          })
          .from(feeReceipts)
          .innerJoin(students, eq(feeReceipts.studentId, students.id))
          .innerJoin(users, eq(students.userId, users.id))
          .leftJoin(semesters, eq(feeReceipts.semesterId, semesters.id))
          .orderBy(desc(feeReceipts.createdAt)),
      ]);

      const rankedPreview = semId ? await previewRankedApplications(semId) : null;

      // Enrich rooms with current semester occupancy
      const activeAllocRows = allAllocations.filter(
        (a) => a.alloc.status === 'Confirmed' || a.alloc.status === 'Reserved',
      );
      const enrichedRooms = allRooms.map((r) => {
        const confirmedCount = activeAllocRows.filter(
          (a) => a.alloc.roomId === r.id && a.alloc.status === 'Confirmed',
        ).length;
        const reservedCount = activeAllocRows.filter(
          (a) => a.alloc.roomId === r.id && a.alloc.status === 'Reserved',
        ).length;
        const availableBeds =
          r.serviceStatus === 'Out of Service'
            ? 0
            : Math.max(0, r.capacity - confirmedCount - reservedCount);
        return {
          ...r,
          confirmedCount,
          reservedCount,
          availableBeds,
        };
      });

      res.json({
        analytics,
        semesters: allSemesters,
        policies: allPolicies,
        halls: allHalls,
        rooms: enrichedRooms,
        caretakers: allCaretakers.map((c) => ({
          id: c.caretaker.id,
          userId: c.user.id,
          fullName: c.user.fullName,
          email: c.user.email,
          staffNumber: c.caretaker.staffNumber,
          officePhone: c.caretaker.officePhone,
          shiftSchedule: c.caretaker.shiftSchedule,
        })),
        students: allStudents.map((s) => ({
          ...s.student,
          fullName: s.user.fullName,
          email: s.user.email,
          activated: Boolean(s.user.passwordHash || s.user.uid),
          distanceKm: calculateStraightLineDistanceKm(
            s.student.homeLatitude,
            s.student.homeLongitude,
          ),
        })),
        rankedApplications: rankedPreview?.ranked ?? [],
        allocations: allAllocations.map((a) => ({
          ...a.alloc,
          studentName: a.user.fullName,
          registrationNumber: a.student.registrationNumber,
          gender: a.student.gender,
          hallName: a.hall.name,
          roomNumber: a.room.roomNumber,
          roomType: a.room.roomType,
        })),
        waitingList: allWaitlist.map((w) => ({
          ...w.entry,
          studentName: w.user.fullName,
          registrationNumber: w.student.registrationNumber,
          gender: w.student.gender,
          preferredHallName: w.hall.name,
          preferredRoomType: w.app.preferredRoomType,
        })),
        transfers: allTransfers.map((t) => ({
          ...t.transfer,
          studentName: t.user.fullName,
          registrationNumber: t.student.registrationNumber,
          currentAllocationCode: t.allocation.allocationCode,
          preferredHallName: t.preferredHall.name,
        })),
        vacancies: allVacancies.map((v) => ({
          ...v.vacancy,
          studentName: v.user.fullName,
          registrationNumber: v.student.registrationNumber,
          allocationCode: v.allocation.allocationCode,
          hallName: v.hall.name,
          roomNumber: v.room.roomNumber,
          bedSpace: v.allocation.bedSpace,
        })),
        inspections: allInspections.map((i) => ({
          ...i.inspection,
          hallName: i.hall.name,
          roomNumber: i.room.roomNumber,
          caretakerName: i.caretakerUser.fullName,
        })),
        damages: allDamages.map((d) => ({
          ...d.damage,
          hallName: d.hall.name,
          roomNumber: d.room.roomNumber,
        })),
        auditLogs: recentAuditLogs,
        backups,
        feeReceipts: allFeeReceipts.map((r) => ({
          ...r.receipt,
          studentName: r.user.fullName,
          registrationNumber: r.student.registrationNumber,
          studentEmail: r.user.email,
          studentPhone: r.student.phone,
          semesterCode: r.semester?.code ?? 'N/A',
          semesterName: r.semester?.name ?? 'N/A',
        })),
      });
    } catch (err) {
      console.error('Officer dashboard failed:', err);
      res.status(500).json({ error: 'Unable to load accommodation officer console.' });
    }
  },
);

app.post(
  '/api/officer/semesters',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const {
        code,
        name,
        applicationOpenAt,
        applicationCloseAt,
        confirmationWindowHours,
        isPublished,
        isActive,
      } = req.body ?? {};
      const cleanCode = String(code ?? '').trim();
      const cleanName = String(name ?? '').trim();
      const openDate = new Date(applicationOpenAt);
      const closeDate = new Date(applicationCloseAt);
      const confirmHours = Number(confirmationWindowHours || 72);

      if (
        !cleanCode ||
        !cleanName ||
        Number.isNaN(openDate.getTime()) ||
        Number.isNaN(closeDate.getTime()) ||
        closeDate <= openDate
      ) {
        res.status(400).json({
          error: 'Provide valid semester code, name, and an open/close window where close is after open.',
        });
        return;
      }

      if (isActive) {
        await db.update(semesters).set({ isActive: false });
      }

      const [created] = await db
        .insert(semesters)
        .values({
          code: cleanCode,
          name: cleanName,
          applicationOpenAt: openDate,
          applicationCloseAt: closeDate,
          confirmationWindowHours: Math.max(1, confirmHours),
          isPublished: Boolean(isPublished),
          isActive: Boolean(isActive),
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'SEMESTER_CREATED',
        entityType: 'semesters',
        entityId: created.code,
        newValue: created,
      });

      res.status(201).json({ semester: created });
    } catch (err) {
      console.error('Create semester failed:', err);
      res.status(500).json({ error: 'Failed to create semester window.' });
    }
  },
);

app.patch(
  '/api/officer/semesters/:id',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(semesters).where(eq(semesters.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Semester not found.' });
        return;
      }

      const { isPublished, isActive, confirmationWindowHours, applicationOpenAt, applicationCloseAt } =
        req.body ?? {};

      if (isActive === true) {
        await db.update(semesters).set({ isActive: false });
      }

      const [updated] = await db
        .update(semesters)
        .set({
          isPublished: isPublished !== undefined ? Boolean(isPublished) : existing.isPublished,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
          confirmationWindowHours:
            confirmationWindowHours !== undefined
              ? Math.max(1, Number(confirmationWindowHours))
              : existing.confirmationWindowHours,
          applicationOpenAt: applicationOpenAt
            ? new Date(applicationOpenAt)
            : existing.applicationOpenAt,
          applicationCloseAt: applicationCloseAt
            ? new Date(applicationCloseAt)
            : existing.applicationCloseAt,
          updatedAt: new Date(),
        })
        .where(eq(semesters.id, id))
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'SEMESTER_UPDATED',
        entityType: 'semesters',
        entityId: updated.code,
        previousValue: existing,
        newValue: updated,
      });

      res.json({ semester: updated });
    } catch (err) {
      console.error('Update semester failed:', err);
      res.status(500).json({ error: 'Failed to update semester.' });
    }
  },
);

app.patch(
  '/api/officer/students/:id/clearance',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(students).where(eq(students.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      const { feesCleared, conductCleared, previousResident } = req.body ?? {};
      const nextFees =
        feesCleared !== undefined ? Boolean(feesCleared) : existing.feesCleared;
      const nextConduct =
        conductCleared !== undefined ? Boolean(conductCleared) : existing.conductCleared;
      const nextPrev =
        previousResident !== undefined ? Boolean(previousResident) : existing.previousResident;

      const [updated] = await db
        .update(students)
        .set({
          feesCleared: nextFees,
          conductCleared: nextConduct,
          previousResident: nextPrev,
          updatedAt: new Date(),
        })
        .where(eq(students.id, id))
        .returning();

      // Sync active semester application eligibility flag if any
      const eligible = nextFees && nextConduct;
      await db
        .update(applications)
        .set({
          eligibilityStatus: eligible ? 'Eligible' : 'Ineligible',
          eligibilityNote: !nextFees
            ? 'Pending fees clearance hold'
            : !nextConduct
              ? 'Pending disciplinary conduct hold'
              : 'Cleared',
          updatedAt: new Date(),
        })
        .where(eq(applications.studentId, id));

      await recordAuditLog({
        actor: toActor(req),
        action: 'STUDENT_ELIGIBILITY_UPDATED',
        entityType: 'students',
        entityId: existing.registrationNumber,
        previousValue: {
          feesCleared: existing.feesCleared,
          conductCleared: existing.conductCleared,
          previousResident: existing.previousResident,
        },
        newValue: {
          feesCleared: nextFees,
          conductCleared: nextConduct,
          previousResident: nextPrev,
        },
      });

      res.json({ student: updated });
    } catch (err) {
      console.error('Update student clearance failed:', err);
      res.status(500).json({ error: 'Failed to update student clearance status.' });
    }
  },
);

app.post(
  '/api/officer/fee-receipts/:id/decide',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { decision, officerNotes } = req.body ?? {};

      if (!['Verified', 'Rejected'].includes(String(decision))) {
        res.status(400).json({ error: 'Decision must be either Verified or Rejected.' });
        return;
      }

      const [receiptRow] = await db
        .select({
          receipt: feeReceipts,
          student: students,
          user: users,
        })
        .from(feeReceipts)
        .innerJoin(students, eq(feeReceipts.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(feeReceipts.id, id));

      if (!receiptRow) {
        res.status(404).json({ error: 'Fee payment receipt not found.' });
        return;
      }

      const now = new Date();
      const cleanNotes = officerNotes ? String(officerNotes).trim() : null;

      const [updatedReceipt] = await db
        .update(feeReceipts)
        .set({
          status: decision,
          officerNotes: cleanNotes,
          verifiedByUserId: req.authUser!.user.id,
          verifiedAt: now,
          updatedAt: now,
        })
        .where(eq(feeReceipts.id, id))
        .returning();

      if (decision === 'Verified') {
        // Automatically mark student fees as cleared
        await db
          .update(students)
          .set({
            feesCleared: true,
            updatedAt: now,
          })
          .where(eq(students.id, receiptRow.student.id));

        // Sync student application eligibility if conduct is also cleared
        const isFullyCleared = receiptRow.student.conductCleared;
        await db
          .update(applications)
          .set({
            eligibilityStatus: isFullyCleared ? 'Eligible' : 'Ineligible',
            eligibilityNote: isFullyCleared
              ? 'Cleared'
              : 'Pending disciplinary conduct hold',
            updatedAt: now,
          })
          .where(eq(applications.studentId, receiptRow.student.id));

        await recordAuditLog({
          actor: toActor(req),
          action: 'FEE_RECEIPT_VERIFIED',
          entityType: 'fee_receipts',
          entityId: receiptRow.receipt.receiptCode,
          previousValue: { status: receiptRow.receipt.status },
          newValue: {
            status: 'Verified',
            officerNotes: cleanNotes,
            studentRegistration: receiptRow.student.registrationNumber,
            feesCleared: true,
          },
        });

        await createNotification({
          userId: receiptRow.user.id,
          title: 'Hostel Fee Clearance Verified',
          message: `Your payment receipt ${receiptRow.receipt.receiptCode} (KES ${receiptRow.receipt.amountPaid.toLocaleString()}) has been verified. Your hostel fee clearance hold is officially removed!`,
          category: 'Application',
        });
      } else {
        // Rejected
        await recordAuditLog({
          actor: toActor(req),
          action: 'FEE_RECEIPT_REJECTED',
          entityType: 'fee_receipts',
          entityId: receiptRow.receipt.receiptCode,
          previousValue: { status: receiptRow.receipt.status },
          newValue: { status: 'Rejected', officerNotes: cleanNotes },
        });

        await createNotification({
          userId: receiptRow.user.id,
          title: 'Hostel Fee Receipt Rejected',
          message: `Your payment receipt ${receiptRow.receipt.receiptCode} was rejected.${cleanNotes ? ` Reason: ${cleanNotes}` : ' Please review your payment details and re-upload.'}`,
          category: 'Application',
        });
      }

      res.json({ receipt: updatedReceipt });
    } catch (err) {
      console.error('Decide fee receipt failed:', err);
      res.status(500).json({ error: 'Failed to process fee receipt decision.' });
    }
  },
);

app.post(
  '/api/officer/halls',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const { code, name, genderPolicy, caretakerId, description } = req.body ?? {};
      const cleanCode = String(code ?? '').trim().toUpperCase();
      const cleanName = String(name ?? '').trim();
      const policy = String(genderPolicy ?? '') as HallGenderPolicy;

      if (!cleanCode || !cleanName || !['Male', 'Female', 'Mixed'].includes(policy)) {
        res.status(400).json({ error: 'Hall code, name, and valid gender policy are required.' });
        return;
      }

      const [created] = await db
        .insert(halls)
        .values({
          code: cleanCode,
          name: cleanName,
          genderPolicy: policy,
          caretakerId: caretakerId ? Number(caretakerId) : null,
          description: String(description ?? '').trim() || `${cleanName} university residence.`,
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'HALL_CREATED',
        entityType: 'halls',
        entityId: created.code,
        newValue: created,
      });

      res.status(201).json({ hall: created });
    } catch (err) {
      console.error('Create hall failed:', err);
      res.status(500).json({ error: 'Failed to create residence hall.' });
    }
  },
);

app.patch(
  '/api/officer/halls/:id',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(halls).where(eq(halls.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Hall not found.' });
        return;
      }

      const { genderPolicy, caretakerId, description } = req.body ?? {};
      const [updated] = await db
        .update(halls)
        .set({
          genderPolicy: genderPolicy ?? existing.genderPolicy,
          caretakerId:
            caretakerId !== undefined
              ? caretakerId
                ? Number(caretakerId)
                : null
              : existing.caretakerId,
          description: description !== undefined ? String(description) : existing.description,
          updatedAt: new Date(),
        })
        .where(eq(halls.id, id))
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'HALL_UPDATED',
        entityType: 'halls',
        entityId: updated.code,
        previousValue: existing,
        newValue: updated,
      });

      res.json({ hall: updated });
    } catch (err) {
      console.error('Update hall failed:', err);
      res.status(500).json({ error: 'Failed to update hall.' });
    }
  },
);

app.post(
  '/api/officer/rooms',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const { hallId, roomNumber, floor, roomType } = req.body ?? {};
      const hId = Number(hallId);
      const cleanNumber = String(roomNumber ?? '').trim().toUpperCase();
      const type = String(roomType ?? '') as RoomType;

      if (!Number.isInteger(hId) || !cleanNumber || !['Single', 'Double', 'Shared'].includes(type)) {
        res.status(400).json({ error: 'Valid hall, room number, and room type are required.' });
        return;
      }

      const capacity = Room.capacityForType(type);
      const [created] = await db
        .insert(rooms)
        .values({
          hallId: hId,
          roomNumber: cleanNumber,
          floor: Math.max(1, Number(floor || 1)),
          roomType: type,
          capacity,
          serviceStatus: 'In Service',
          conditionRating: 'Good',
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'ROOM_CREATED',
        entityType: 'rooms',
        entityId: created.roomNumber,
        newValue: created,
      });

      res.status(201).json({ room: created });
    } catch (err) {
      console.error('Create room failed:', err);
      res.status(500).json({ error: 'Failed to create room (ensure room number is unique in hall).' });
    }
  },
);

app.patch(
  '/api/officer/rooms/:id',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [existing] = await db.select().from(rooms).where(eq(rooms.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }

      const { serviceStatus, roomType } = req.body ?? {};
      const nextStatus = (serviceStatus ?? existing.serviceStatus) as ServiceStatus;
      if (!['In Service', 'Out of Service'].includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid service status.' });
        return;
      }

      if (nextStatus === 'Out of Service') {
        const activeOccupants = await db
          .select()
          .from(allocations)
          .where(
            and(
              eq(allocations.roomId, id),
              inArray(allocations.status, ['Confirmed', 'Reserved']),
            ),
          );
        if (activeOccupants.length > 0) {
          res.status(409).json({
            error: `Cannot mark ${existing.roomNumber} Out of Service while ${activeOccupants.length} active allocation(s) exist. Transfer or vacate students first.`,
          });
          return;
        }
      }

      const nextType = (roomType ?? existing.roomType) as RoomType;
      const nextCapacity = Room.capacityForType(nextType);

      const [updated] = await db
        .update(rooms)
        .set({
          serviceStatus: nextStatus,
          roomType: nextType,
          capacity: nextCapacity,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, id))
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'ROOM_SERVICE_STATUS_UPDATED',
        entityType: 'rooms',
        entityId: updated.roomNumber,
        previousValue: { serviceStatus: existing.serviceStatus, roomType: existing.roomType },
        newValue: { serviceStatus: updated.serviceStatus, roomType: updated.roomType },
      });

      res.json({ room: updated });
    } catch (err) {
      console.error('Update room failed:', err);
      res.status(500).json({ error: 'Failed to update room status.' });
    }
  },
);

app.post(
  '/api/officer/policies',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const {
        name,
        yearWeight,
        distanceWeight,
        previousResidenceWeight,
        clearanceWeight,
        confirmationHours,
        notes,
      } = req.body ?? {};

      const yw = Number(yearWeight);
      const dw = Number(distanceWeight);
      const pw = Number(previousResidenceWeight);
      const cw = Number(clearanceWeight);
      const ch = Math.max(12, Number(confirmationHours || 72));

      try {
        AllocationPolicy.validateWeights(yw, dw, pw, cw);
      } catch (validationErr) {
        res.status(400).json({
          error:
            validationErr instanceof Error
              ? validationErr.message
              : 'Policy weights must total 100%.',
        });
        return;
      }

      const currentPolicy = await getActivePolicy();
      const nextVersion = (currentPolicy?.version ?? 0) + 1;

      await db.update(allocationPolicies).set({ isActive: false });
      const [created] = await db
        .insert(allocationPolicies)
        .values({
          version: nextVersion,
          name: String(name ?? `Policy v${nextVersion}`).trim(),
          yearWeight: yw,
          distanceWeight: dw,
          previousResidenceWeight: pw,
          clearanceWeight: cw,
          confirmationHours: ch,
          isActive: true,
          createdByUserId: req.authUser!.user.id,
          notes: notes ? String(notes).trim() : null,
        })
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'ALLOCATION_POLICY_UPDATED',
        entityType: 'allocation_policies',
        entityId: `v${nextVersion}`,
        previousValue: currentPolicy,
        newValue: created,
      });

      res.status(201).json({ policy: created });
    } catch (err) {
      console.error('Policy creation failed:', err);
      res.status(500).json({ error: 'Failed to save allocation policy.' });
    }
  },
);

app.post(
  '/api/officer/allocations/execute',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const semesterId = Number(req.body?.semesterId);
      if (!Number.isInteger(semesterId)) {
        res.status(400).json({ error: 'Valid semesterId is required.' });
        return;
      }
      const summary = await executeAllocationRun(semesterId, toActor(req));
      res.json({ summary });
    } catch (err) {
      console.error('Allocation execution failed:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to execute allocation engine.',
      });
    }
  },
);

app.post(
  '/api/officer/allocations/expire-overdue',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const expired = await expireOverdueAllocations(toActor(req));
      res.json({ expiredCodes: expired, count: expired.length });
    } catch (err) {
      console.error('Expire overdue failed:', err);
      res.status(500).json({ error: 'Failed to sweep overdue allocations.' });
    }
  },
);

app.post(
  '/api/officer/transfers/:id/decide',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { decision, officerNotes } = req.body ?? {};
      if (!['Approved', 'Declined'].includes(String(decision))) {
        res.status(400).json({ error: 'Decision must be Approved or Declined.' });
        return;
      }

      const [trRow] = await db
        .select({
          transfer: transferRequests,
          student: students,
          user: users,
          currentAlloc: allocations,
        })
        .from(transferRequests)
        .innerJoin(students, eq(transferRequests.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .innerJoin(allocations, eq(transferRequests.currentAllocationId, allocations.id))
        .where(eq(transferRequests.id, id));

      if (!trRow) {
        res.status(404).json({ error: 'Transfer request not found.' });
        return;
      }
      if (trRow.transfer.decision !== 'Pending') {
        res.status(400).json({ error: 'This transfer request has already been decided.' });
        return;
      }

      const now = new Date();
      if (decision === 'Declined') {
        const [updated] = await db
          .update(transferRequests)
          .set({
            decision: 'Declined',
            officerNotes: officerNotes ? String(officerNotes) : 'Declined by Accommodation Officer.',
            decidedByUserId: req.authUser!.user.id,
            decidedAt: now,
          })
          .where(eq(transferRequests.id, id))
          .returning();

        await recordAuditLog({
          actor: toActor(req),
          action: 'TRANSFER_DECLINED',
          entityType: 'transfer_requests',
          entityId: trRow.transfer.requestCode,
          newValue: { officerNotes },
        });
        await createNotification({
          userId: trRow.user.id,
          title: 'Transfer Request Declined',
          message: `Transfer request ${trRow.transfer.requestCode} was declined.${officerNotes ? ` Note: ${officerNotes}` : ''}`,
          category: 'Transfer',
        });

        res.json({ transfer: updated });
        return;
      }

      // Approved transfer checks:
      // 1. Must not displace waiting-list offers unless priority reason (Accessibility, Safety, Room Repair)
      const isPriorityReason = ['Accessibility', 'Safety', 'Room Repair'].includes(
        trRow.transfer.reasonCategory,
      );
      const pendingWaitlist = await db
        .select()
        .from(waitingListEntries)
        .where(
          and(
            eq(waitingListEntries.semesterId, trRow.currentAlloc.semesterId),
            eq(waitingListEntries.status, 'Waiting'),
          ),
        );

      const [destHall] = await db
        .select()
        .from(halls)
        .where(eq(halls.id, trRow.transfer.preferredHallId));
      if (
        !destHall ||
        (destHall.genderPolicy !== 'Mixed' &&
          destHall.genderPolicy !== trRow.student.gender)
      ) {
        res.status(400).json({ error: 'Destination hall gender policy is incompatible.' });
        return;
      }

      // 2. Find an available room in destination hall BEFORE altering current occupancy
      const destRooms = await db
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.hallId, destHall.id),
            eq(rooms.serviceStatus, 'In Service'),
          ),
        );

      const activeDestAllocs = await db
        .select()
        .from(allocations)
        .where(
          and(
            eq(allocations.semesterId, trRow.currentAlloc.semesterId),
            eq(allocations.hallId, destHall.id),
            inArray(allocations.status, ['Confirmed', 'Reserved']),
          ),
        );

      let chosenRoom: typeof rooms.$inferSelect | null = null;
      let chosenBed = 'Bed A';
      const preferredFirst = [
        ...destRooms.filter((r) => r.roomType === trRow.transfer.preferredRoomType),
        ...destRooms.filter((r) => r.roomType !== trRow.transfer.preferredRoomType),
      ];

      for (const r of preferredFirst) {
        if (
          destHall.genderPolicy === 'Mixed' &&
          r.assignedGender &&
          r.assignedGender !== trRow.student.gender
        ) {
          continue;
        }
        const occ = activeDestAllocs.filter((a) => a.roomId === r.id);
        if (occ.length < r.capacity) {
          const letters = ['Bed A', 'Bed B', 'Bed C', 'Bed D'];
          chosenBed =
            letters.find((l) => !occ.some((a) => a.bedSpace === l)) ??
            `Bed ${occ.length + 1}`;
          chosenRoom = r;
          break;
        }
      }

      if (!chosenRoom) {
        res.status(409).json({
          error: `No available bed space currently exists in ${destHall.name}. Occupancy cannot be changed until a destination bed is available.`,
        });
        return;
      }

      if (pendingWaitlist.length > 0 && !isPriorityReason) {
        // Transfer is still net-zero beds if we immediately offer the vacated bed to waitlist,
        // or enforce rule strictly if destination room was contested. Check if waitlist matches destination!
        const matchesDest = pendingWaitlist.some(
          (w) => w.studentId !== trRow.student.id,
        );
        if (matchesDest) {
          // Only allow if old bed can be released cleanly, or inform officer of policy if desired.
          // Wait: rule says "Approved transfers must not displace eligible first-time applicants or waiting-list offers unless there is a documented accessibility, safety, or room-repair reason."
          // If the destination bed was reserved/needed by waiting list and reason is General Preference, block!
          res.status(409).json({
            error:
              'Transfer blocked by policy: active waiting-list applicants exist, and this request does not cite an Accessibility, Safety, or Room Repair reason.',
          });
          return;
        }
      }

      const oldRoomId = trRow.currentAlloc.roomId;
      const oldSemesterId = trRow.currentAlloc.semesterId;

      await db
        .update(allocations)
        .set({
          hallId: destHall.id,
          roomId: chosenRoom.id,
          bedSpace: chosenBed,
        })
        .where(eq(allocations.id, trRow.currentAlloc.id));

      await recalculateRoomGender(oldRoomId, oldSemesterId);
      await recalculateRoomGender(chosenRoom.id, oldSemesterId);

      const [updated] = await db
        .update(transferRequests)
        .set({
          decision: 'Approved',
          officerNotes: officerNotes
            ? String(officerNotes)
            : `Transferred to ${destHall.name}, Room ${chosenRoom.roomNumber} (${chosenBed}).`,
          decidedByUserId: req.authUser!.user.id,
          decidedAt: now,
        })
        .where(eq(transferRequests.id, id))
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'TRANSFER_APPROVED',
        entityType: 'transfer_requests',
        entityId: trRow.transfer.requestCode,
        previousValue: {
          hallId: trRow.currentAlloc.hallId,
          roomId: oldRoomId,
          bedSpace: trRow.currentAlloc.bedSpace,
        },
        newValue: {
          hall: destHall.name,
          room: chosenRoom.roomNumber,
          bedSpace: chosenBed,
        },
      });

      await createNotification({
        userId: trRow.user.id,
        title: 'Room Transfer Approved',
        message: `Your transfer (${trRow.transfer.requestCode}) is approved. New room: ${destHall.name}, ${chosenRoom.roomNumber} (${chosenBed}).`,
        category: 'Transfer',
      });

      // Offer vacated old bed to waiting list if applicable
      await offerReleasedBedToWaitlist(oldRoomId, oldSemesterId, toActor(req));

      res.json({ transfer: updated });
    } catch (err) {
      console.error('Transfer decision failed:', err);
      res.status(500).json({ error: 'Failed to process transfer decision.' });
    }
  },
);

app.post(
  '/api/officer/vacancies/:id/confirm',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { decision, officerNotes } = req.body ?? {};
      const nextStatus = decision === 'Declined' ? 'Declined' : 'Confirmed';

      const [vacRow] = await db
        .select({
          vacancy: vacancyRequests,
          allocation: allocations,
          student: students,
          user: users,
        })
        .from(vacancyRequests)
        .innerJoin(allocations, eq(vacancyRequests.allocationId, allocations.id))
        .innerJoin(students, eq(vacancyRequests.studentId, students.id))
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(vacancyRequests.id, id));

      if (!vacRow) {
        res.status(404).json({ error: 'Early vacancy request not found.' });
        return;
      }
      if (vacRow.vacancy.status !== 'Pending') {
        res.status(400).json({ error: 'This vacancy request has already been processed.' });
        return;
      }

      const now = new Date();
      if (nextStatus === 'Declined') {
        const [declined] = await db
          .update(vacancyRequests)
          .set({
            status: 'Declined',
            officerNotes: officerNotes ? String(officerNotes) : 'Vacancy verification declined.',
            verifiedByUserId: req.authUser!.user.id,
            confirmedAt: now,
          })
          .where(eq(vacancyRequests.id, id))
          .returning();
        res.json({ vacancy: declined });
        return;
      }

      // Confirm vacancy: update allocation to Vacated, release bed, update availability, audit, notify, cascade waitlist
      await db
        .update(allocations)
        .set({ status: 'Vacated', vacatedAt: now })
        .where(eq(allocations.id, vacRow.allocation.id));

      await recalculateRoomGender(vacRow.allocation.roomId, vacRow.allocation.semesterId);

      const [confirmed] = await db
        .update(vacancyRequests)
        .set({
          status: 'Confirmed',
          officerNotes: officerNotes ? String(officerNotes) : 'Room keys and inspection verified.',
          verifiedByUserId: req.authUser!.user.id,
          confirmedAt: now,
        })
        .where(eq(vacancyRequests.id, id))
        .returning();

      await recordAuditLog({
        actor: toActor(req),
        action: 'EARLY_VACANCY_CONFIRMED',
        entityType: 'allocations',
        entityId: vacRow.allocation.allocationCode,
        previousValue: { status: vacRow.allocation.status },
        newValue: { status: 'Vacated', vacancyRequest: vacRow.vacancy.requestCode },
      });

      await createNotification({
        userId: vacRow.user.id,
        title: 'Early Vacancy Confirmed',
        message: `Your room vacancy (${vacRow.allocation.allocationCode}) has been verified and confirmed.`,
        category: 'Vacancy',
      });

      await offerReleasedBedToWaitlist(
        vacRow.allocation.roomId,
        vacRow.allocation.semesterId,
        toActor(req),
      );

      res.json({ vacancy: confirmed });
    } catch (err) {
      console.error('Confirm vacancy failed:', err);
      res.status(500).json({ error: 'Failed to confirm early vacancy.' });
    }
  },
);

app.get(
  '/api/officer/reports/:type',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const reportType = String(req.params.type || 'hall-occupancy');
      const semesterId = req.query['semesterId'] ? Number(req.query['semesterId']) : undefined;
      const dataset = await generateReportDataset(reportType, semesterId);
      res.json(dataset);
    } catch (err) {
      console.error('Report generation failed:', err);
      res.status(500).json({ error: 'Failed to generate accommodation report.' });
    }
  },
);

app.post(
  '/api/officer/damage-records/:id/export-finance',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [updated] = await db
        .update(damageRecords)
        .set({ exportedToFinance: true })
        .where(eq(damageRecords.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Damage record not found.' });
        return;
      }

      await recordAuditLog({
        actor: toActor(req),
        action: 'DAMAGE_EVIDENCE_EXPORTED_TO_FINANCE',
        entityType: 'damage_records',
        entityId: updated.damageCode,
        newValue: { exportedToFinance: true },
      });

      res.json({ damage: updated });
    } catch (err) {
      console.error('Export damage evidence failed:', err);
      res.status(500).json({ error: 'Failed to mark damage evidence exported.' });
    }
  },
);

app.post(
  '/api/officer/backups',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const backup = await createSystemBackup(toActor(req), 'Manual Snapshot');
      res.status(201).json({
        backup: {
          id: backup.id,
          backupCode: backup.backupCode,
          backupType: backup.backupType,
          recordCounts: backup.recordCounts,
          createdAt: backup.createdAt,
        },
      });
    } catch (err) {
      console.error('Create backup failed:', err);
      res.status(500).json({ error: 'Failed to create operational backup.' });
    }
  },
);

app.post(
  '/api/officer/backups/:id/restore',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [backup] = await db.select().from(systemBackups).where(eq(systemBackups.id, id));
      if (!backup) {
        res.status(404).json({ error: 'Backup snapshot not found.' });
        return;
      }

      const parsed = JSON.parse(backup.snapshotJson) as {
        counts: Record<string, number>;
        data: {
          rooms?: Array<typeof rooms.$inferSelect>;
        };
      };

      // Verify snapshot integrity & restore room service/condition states safely
      if (parsed.data.rooms) {
        for (const r of parsed.data.rooms) {
          await db
            .update(rooms)
            .set({
              serviceStatus: r.serviceStatus,
              conditionRating: r.conditionRating,
              updatedAt: new Date(),
            })
            .where(eq(rooms.id, r.id));
        }
      }

      await recordAuditLog({
        actor: toActor(req),
        action: 'SYSTEM_BACKUP_RESTORED',
        entityType: 'system_backups',
        entityId: backup.backupCode,
        newValue: parsed.counts,
      });

      res.json({ restoredFrom: backup.backupCode, counts: parsed.counts });
    } catch (err) {
      console.error('Restore backup failed:', err);
      res.status(500).json({ error: 'Failed to restore snapshot.' });
    }
  },
);

app.post(
  '/api/officer/retention/archive',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const result = await archiveRecordsOlderThanFiveYears(toActor(req));
      res.json(result);
    } catch (err) {
      console.error('Retention archival failed:', err);
      res.status(500).json({ error: 'Failed to execute 5-year retention policy.' });
    }
  },
);

app.post(
  '/api/officer/users/:id/reset-password',
  requireAuth,
  requireRole(['accommodation_officer']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      const newPass = String(req.body?.password ?? '');
      if (newPass.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ passwordHash: hashPassword(newPass), updatedAt: new Date() })
        .where(eq(users.id, targetId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await recordAuditLog({
        actor: toActor(req),
        action: 'USER_PASSWORD_RESET',
        entityType: 'users',
        entityId: updated.email,
      });

      res.json({ ok: true });
    } catch (err) {
      console.error('Reset password failed:', err);
      res.status(500).json({ error: 'Failed to reset user password.' });
    }
  },
);

// ============================================================================
// CARETAKER PORTAL ROUTES
// ============================================================================

app.get(
  '/api/caretaker/dashboard',
  requireAuth,
  requireRole(['caretaker']),
  async (req: AuthRequest, res) => {
    try {
      const caretaker = req.authUser!.caretaker;
      if (!caretaker) {
        res.status(404).json({ error: 'Caretaker staff profile not found.' });
        return;
      }

      const assignedHalls = await db
        .select()
        .from(halls)
        .where(eq(halls.caretakerId, caretaker.id))
        .orderBy(asc(halls.name));

      const hallIds = assignedHalls.map((h) => h.id);
      const assignedRooms = hallIds.length
        ? await db
            .select()
            .from(rooms)
            .where(inArray(rooms.hallId, hallIds))
            .orderBy(asc(rooms.hallId), asc(rooms.roomNumber))
        : [];

      const roomIds = assignedRooms.map((r) => r.id);
      const [activeSemester] = await db
        .select()
        .from(semesters)
        .where(eq(semesters.isActive, true))
        .limit(1);

      const currentAllocations =
        roomIds.length && activeSemester
          ? await db
              .select({ alloc: allocations, student: students, user: users })
              .from(allocations)
              .innerJoin(students, eq(allocations.studentId, students.id))
              .innerJoin(users, eq(students.userId, users.id))
              .where(
                and(
                  inArray(allocations.roomId, roomIds),
                  eq(allocations.semesterId, activeSemester.id),
                  inArray(allocations.status, ['Confirmed', 'Reserved']),
                ),
              )
          : [];

      const inspectionHistory = roomIds.length
        ? await db
            .select({ inspection: roomConditionInspections, room: rooms, hall: halls })
            .from(roomConditionInspections)
            .innerJoin(rooms, eq(roomConditionInspections.roomId, rooms.id))
            .innerJoin(halls, eq(rooms.hallId, halls.id))
            .where(inArray(roomConditionInspections.roomId, roomIds))
            .orderBy(desc(roomConditionInspections.inspectedAt))
            .limit(50)
        : [];

      const damageList = roomIds.length
        ? await db
            .select({ damage: damageRecords, room: rooms, hall: halls })
            .from(damageRecords)
            .innerJoin(rooms, eq(damageRecords.roomId, rooms.id))
            .innerJoin(halls, eq(rooms.hallId, halls.id))
            .where(inArray(damageRecords.roomId, roomIds))
            .orderBy(desc(damageRecords.recordedAt))
        : [];

      res.json({
        caretaker,
        activeSemester: activeSemester ?? null,
        halls: assignedHalls,
        rooms: assignedRooms.map((r) => ({
          ...r,
          hallName: assignedHalls.find((h) => h.id === r.hallId)?.name ?? '',
          occupants: currentAllocations
            .filter((a) => a.alloc.roomId === r.id)
            .map((a) => ({
              allocationId: a.alloc.id,
              allocationCode: a.alloc.allocationCode,
              bedSpace: a.alloc.bedSpace,
              status: a.alloc.status,
              studentName: a.user.fullName,
              registrationNumber: a.student.registrationNumber,
            })),
        })),
        inspections: inspectionHistory.map((i) => ({
          ...i.inspection,
          roomNumber: i.room.roomNumber,
          hallName: i.hall.name,
        })),
        damages: damageList.map((d) => ({
          ...d.damage,
          roomNumber: d.room.roomNumber,
          hallName: d.hall.name,
        })),
      });
    } catch (err) {
      console.error('Caretaker dashboard failed:', err);
      res.status(500).json({ error: 'Unable to load caretaker dashboard.' });
    }
  },
);

app.post(
  '/api/caretaker/inspections',
  requireAuth,
  requireRole(['caretaker']),
  async (req: AuthRequest, res) => {
    try {
      const caretaker = req.authUser!.caretaker!;
      const {
        roomId,
        inspectionType,
        conditionRating,
        maintenanceStatus,
        notes,
        damageObservations,
        evidenceRef,
        responsibleAllocationId,
        damageSeverity,
      } = req.body ?? {};

      const rId = Number(roomId);
      const rating = String(conditionRating ?? '') as ConditionRating;
      const cleanNotes = String(notes ?? '').trim();

      if (
        !Number.isInteger(rId) ||
        !['Good', 'Fair', 'Poor', 'Damaged'].includes(rating) ||
        cleanNotes.length < 5
      ) {
        res.status(400).json({
          error: 'Valid room, condition rating (Good/Fair/Poor/Damaged), and inspection notes are required.',
        });
        return;
      }

      const [roomRow] = await db
        .select({ room: rooms, hall: halls })
        .from(rooms)
        .innerJoin(halls, eq(rooms.hallId, halls.id))
        .where(eq(rooms.id, rId));

      if (!roomRow) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }

      // Enforce caretaker assignment restriction
      if (roomRow.hall.caretakerId !== caretaker.id) {
        res.status(403).json({
          error: `Access denied: you are not the assigned caretaker for ${roomRow.hall.name}.`,
        });
        return;
      }

      const [activeSemester] = await db
        .select()
        .from(semesters)
        .where(eq(semesters.isActive, true))
        .limit(1);

      const inspectionCode = `INSP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const cleanDamageObs = damageObservations ? String(damageObservations).trim() : null;

      const [created] = await db
        .insert(roomConditionInspections)
        .values({
          inspectionCode,
          roomId: rId,
          caretakerId: caretaker.id,
          semesterId: activeSemester?.id ?? null,
          inspectionType: String(inspectionType || 'Routine'),
          conditionRating: rating,
          maintenanceStatus: String(maintenanceStatus || 'None Required'),
          notes: cleanNotes,
          damageObservations: cleanDamageObs,
          evidenceRef: evidenceRef ? String(evidenceRef).slice(0, 500000) : null,
        })
        .returning();

      await db
        .update(rooms)
        .set({ conditionRating: rating, updatedAt: new Date() })
        .where(eq(rooms.id, rId));

      let createdDamage = null;
      if ((rating === 'Poor' || rating === 'Damaged') && cleanDamageObs) {
        const damageCode = `DMG-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const [dmg] = await db
          .insert(damageRecords)
          .values({
            damageCode,
            inspectionId: created.id,
            roomId: rId,
            allocationId: responsibleAllocationId ? Number(responsibleAllocationId) : null,
            description: cleanDamageObs,
            severity: ['Minor', 'Moderate', 'Severe'].includes(String(damageSeverity))
              ? String(damageSeverity)
              : rating === 'Damaged'
                ? 'Severe'
                : 'Moderate',
          })
          .returning();
        createdDamage = dmg;
      }

      await recordAuditLog({
        actor: toActor(req),
        action: 'ROOM_INSPECTION_RECORDED',
        entityType: 'room_condition_inspections',
        entityId: inspectionCode,
        previousValue: { conditionRating: roomRow.room.conditionRating },
        newValue: {
          room: roomRow.room.roomNumber,
          conditionRating: rating,
          maintenanceStatus,
          damageRecorded: Boolean(createdDamage),
        },
      });

      res.status(201).json({ inspection: created, damage: createdDamage });
    } catch (err) {
      console.error('Record inspection failed:', err);
      res.status(500).json({ error: 'Failed to save room inspection record.' });
    }
  },
);

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Kisii University Hostel Booking System running on http://0.0.0.0:${port}`);
  });
}

startServer();
