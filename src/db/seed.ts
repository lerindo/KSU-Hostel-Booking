import { count, eq } from 'drizzle-orm';
import { db, initSchemaIfNeeded } from './index.ts';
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
  transferRequests,
  users,
  vacancyRequests,
  waitingListEntries,
} from './schema.ts';
import { calculateStraightLineDistanceKm, KENYAN_SUB_COUNTIES } from '../domain/models.ts';
import { computeApplicationScore } from '../services/allocationEngine.ts';
import { hashPassword } from '../services/authService.ts';

let seedPromise: Promise<void> | null = null;

function subCounty(name: string) {
  return (
    KENYAN_SUB_COUNTIES.find((s) => s.name === name) ?? KENYAN_SUB_COUNTIES[0]
  );
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      await initSchemaIfNeeded();
      await runSeedIfEmpty();
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const [{ value: hallCount }] = await db.select({ value: count() }).from(halls);
  if (hallCount > 0) return;

  // 1. System Admin / Accommodation Officer (seeded with default credentials & Google SSO linkable)
  const [officerUser] = await db
    .insert(users)
    .values({
      email: 'felyxhidi@gmail.com',
      fullName: 'System Administrator',
      role: 'accommodation_officer',
      staffOrRegNumber: '0705305808',
      passwordHash: hashPassword('Admin@123'),
    })
    .returning();

  await db.insert(accommodationOfficers).values({
    userId: officerUser.id,
    staffNumber: '0705305808',
    title: 'System Administrator & Chief Accommodation Officer',
  });

  // 2. Caretakers
  const caretakerSeeds = [
    {
      email: 'james.moseti@kisiiuniversity.ac.ke',
      fullName: 'James Moseti',
      staffNumber: 'KSU/STAFF/CT/001',
      phone: '+254 712 340 101',
      shift: '07:30 - 16:30 EAT',
    },
    {
      email: 'grace.kemunto@kisiiuniversity.ac.ke',
      fullName: 'Grace Kemunto',
      staffNumber: 'KSU/STAFF/CT/002',
      phone: '+254 712 340 102',
      shift: '08:00 - 17:00 EAT',
    },
    {
      email: 'david.onyango@kisiiuniversity.ac.ke',
      fullName: 'David Onyango',
      staffNumber: 'KSU/STAFF/CT/003',
      phone: '+254 712 340 103',
      shift: '08:00 - 17:00 EAT',
    },
  ];

  const caretakerIds: number[] = [];
  for (const ct of caretakerSeeds) {
    const [u] = await db
      .insert(users)
      .values({
        email: ct.email,
        fullName: ct.fullName,
        role: 'caretaker',
        staffOrRegNumber: ct.staffNumber,
      })
      .returning();
    const [c] = await db
      .insert(caretakers)
      .values({
        userId: u.id,
        staffNumber: ct.staffNumber,
        officePhone: ct.phone,
        shiftSchedule: ct.shift,
      })
      .returning();
    caretakerIds.push(c.id);
  }

  // 3. Halls
  const [nymHall, gusHall, lkvHall, eldHall] = await db
    .insert(halls)
    .values([
      {
        code: 'NYM',
        name: 'Nyamira Hall',
        genderPolicy: 'Female',
        caretakerId: caretakerIds[0],
        description:
          'Main campus female residence block adjacent to the Central Library with dedicated study bays.',
      },
      {
        code: 'GUS',
        name: 'Gusii Hall',
        genderPolicy: 'Male',
        caretakerId: caretakerIds[1],
        description:
          'Primary male residence complex near the Science & Technology quadrangle.',
      },
      {
        code: 'LKV',
        name: 'Lakeview Residence',
        genderPolicy: 'Mixed',
        caretakerId: caretakerIds[2],
        description:
          'Mixed-hall wings with strict same-gender room allocation and quiet postgraduate study floors.',
      },
      {
        code: 'ELD',
        name: 'Eldoret Annex',
        genderPolicy: 'Female',
        caretakerId: caretakerIds[0],
        description:
          'Eastern hillside female residence annex featuring newly refurbished double and shared rooms.',
      },
    ])
    .returning();

  // 4. Rooms (Single=1, Double=2, Shared=4)
  const roomRows = await db
    .insert(rooms)
    .values([
      // Nyamira Hall (Female) - 9 beds total
      { hallId: nymHall.id, roomNumber: 'NYM-101', floor: 1, roomType: 'Single', capacity: 1, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: nymHall.id, roomNumber: 'NYM-102', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: nymHall.id, roomNumber: 'NYM-103', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Fair' },
      { hallId: nymHall.id, roomNumber: 'NYM-201', floor: 2, roomType: 'Shared', capacity: 4, serviceStatus: 'In Service', conditionRating: 'Good' },
      // Gusii Hall (Male) - 9 beds total
      { hallId: gusHall.id, roomNumber: 'GUS-101', floor: 1, roomType: 'Single', capacity: 1, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: gusHall.id, roomNumber: 'GUS-102', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: gusHall.id, roomNumber: 'GUS-103', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Fair' },
      { hallId: gusHall.id, roomNumber: 'GUS-201', floor: 2, roomType: 'Shared', capacity: 4, serviceStatus: 'In Service', conditionRating: 'Good' },
      // Lakeview Residence (Mixed) - 8 beds total
      { hallId: lkvHall.id, roomNumber: 'LKV-101', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: lkvHall.id, roomNumber: 'LKV-102', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: lkvHall.id, roomNumber: 'LKV-201', floor: 2, roomType: 'Shared', capacity: 4, serviceStatus: 'In Service', conditionRating: 'Fair' },
      // Eldoret Annex (Female) - 6 in-service beds + 1 Out of Service room
      { hallId: eldHall.id, roomNumber: 'ELD-101', floor: 1, roomType: 'Double', capacity: 2, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: eldHall.id, roomNumber: 'ELD-102', floor: 1, roomType: 'Shared', capacity: 4, serviceStatus: 'In Service', conditionRating: 'Good' },
      { hallId: eldHall.id, roomNumber: 'ELD-204', floor: 2, roomType: 'Double', capacity: 2, serviceStatus: 'Out of Service', conditionRating: 'Damaged' },
    ])
    .returning();

  // 5. Semesters
  const now = new Date();
  const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
  const fourMonthsAgo = new Date(now.getTime() - 120 * 24 * 60 * 60 * 1000);
  const openStart = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
  const openEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const [pastSemester, activeSemester] = await db
    .insert(semesters)
    .values([
      {
        code: '2025/2026-S2',
        name: '2025/2026 Academic Year - Semester 2',
        applicationOpenAt: sixMonthsAgo,
        applicationCloseAt: fourMonthsAgo,
        confirmationWindowHours: 72,
        isPublished: true,
        isActive: false,
      },
      {
        code: '2026/2027-S1',
        name: '2026/2027 Academic Year - Semester 1',
        applicationOpenAt: openStart,
        applicationCloseAt: openEnd,
        confirmationWindowHours: 72,
        isPublished: true,
        isActive: true,
      },
    ])
    .returning();

  // 6. Allocation Policies (with version history)
  const [, activePolicy] = await db
    .insert(allocationPolicies)
    .values([
      {
        version: 1,
        name: '2025/2026 Standard Equity Policy',
        yearWeight: 40,
        distanceWeight: 30,
        previousResidenceWeight: 20,
        clearanceWeight: 10,
        confirmationHours: 72,
        isActive: false,
        createdByUserId: officerUser.id,
        notes: 'Baseline senate-approved weighting.',
      },
      {
        version: 2,
        name: '2026/2027 Approved Fair Access Policy',
        yearWeight: 40,
        distanceWeight: 30,
        previousResidenceWeight: 20,
        clearanceWeight: 10,
        confirmationHours: 72,
        isActive: true,
        createdByUserId: officerUser.id,
        notes: 'Maintains 72-hour confirmation window and transparent tie-breaking audit.',
      },
    ])
    .returning();

  // 7. Students (12 realistic Kisii University students)
  const studentSeeds = [
    {
      email: 'amina.omondi@kisiiuniversity.ac.ke',
      fullName: 'Amina Omondi',
      regNo: 'KSU/CIT/0042/2023',
      programme: 'BSc. Computer Science',
      year: 4,
      gender: 'Female',
      subCounty: 'Mvita',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 001',
    },
    {
      email: 'faith.chebet@kisiiuniversity.ac.ke',
      fullName: 'Faith Chebet',
      regNo: 'KSU/EDU/0118/2023',
      programme: 'BEd. Science',
      year: 4,
      gender: 'Female',
      subCounty: 'Eldoret / Ainabkoi',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 002',
    },
    {
      email: 'brian.kiprop@kisiiuniversity.ac.ke',
      fullName: 'Brian Kiprop',
      regNo: 'KSU/ENG/0204/2023',
      programme: 'BSc. Civil Engineering',
      year: 4,
      gender: 'Male',
      subCounty: 'Turkana Central',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 003',
    },
    {
      email: 'kevin.mwangi@kisiiuniversity.ac.ke',
      fullName: 'Kevin Mwangi',
      regNo: 'KSU/COM/0310/2024',
      programme: 'Bachelor of Commerce',
      year: 3,
      gender: 'Male',
      subCounty: 'Nyeri Central',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 004',
    },
    {
      email: 'mercy.wanjiku@kisiiuniversity.ac.ke',
      fullName: 'Mercy Wanjiku',
      regNo: 'KSU/MED/0089/2024',
      programme: 'BSc. Nursing',
      year: 3,
      gender: 'Female',
      subCounty: 'Thika Town',
      previousResident: true,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 005',
    },
    {
      email: 'hassan.abdi@kisiiuniversity.ac.ke',
      fullName: 'Hassan Abdi',
      regNo: 'KSU/LAW/0155/2024',
      programme: 'LLB Bachelor of Laws',
      year: 3,
      gender: 'Male',
      subCounty: 'Garissa Township',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 006',
    },
    {
      email: 'esther.nyambura@kisiiuniversity.ac.ke',
      fullName: 'Esther Nyambura',
      regNo: 'KSU/AGR/0412/2025',
      programme: 'BSc. Agribusiness',
      year: 2,
      gender: 'Female',
      subCounty: 'Nakuru Town East',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 007',
    },
    {
      email: 'dennis.otieno@kisiiuniversity.ac.ke',
      fullName: 'Dennis Otieno',
      regNo: 'KSU/CIT/0520/2025',
      programme: 'BSc. Software Engineering',
      year: 2,
      gender: 'Male',
      subCounty: 'Kisumu Central',
      previousResident: true,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 008',
    },
    {
      email: 'sharon.kwamboka@kisiiuniversity.ac.ke',
      fullName: 'Sharon Kwamboka',
      regNo: 'KSU/BSc/0601/2026',
      programme: 'BSc. Applied Statistics',
      year: 1,
      gender: 'Female',
      subCounty: 'Kitutu Chache South',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 009',
    },
    {
      email: 'samuel.mutua@kisiiuniversity.ac.ke',
      fullName: 'Samuel Mutua',
      regNo: 'KSU/HIS/0488/2025',
      programme: 'BA. Economics',
      year: 2,
      gender: 'Male',
      subCounty: 'Machakos Town',
      previousResident: false,
      feesCleared: false, // Pending fees clearance!
      conductCleared: true,
      phone: '+254 720 111 010',
    },
    {
      email: 'cynthia.akinyi@kisiiuniversity.ac.ke',
      fullName: 'Cynthia Akinyi',
      regNo: 'KSU/EDU/0711/2026',
      programme: 'BEd. Arts',
      year: 1,
      gender: 'Female',
      subCounty: 'Homa Bay Town',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 011',
    },
    {
      email: 'victor.kiplagat@kisiiuniversity.ac.ke',
      fullName: 'Victor Kiplagat',
      regNo: 'KSU/CIT/0755/2026',
      programme: 'BSc. Information Technology',
      year: 1,
      gender: 'Male',
      subCounty: 'Kericho East',
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      phone: '+254 720 111 012',
    },
  ];

  const createdStudents: Array<{
    student: typeof students.$inferSelect;
    user: typeof users.$inferSelect;
  }> = [];

  for (const st of studentSeeds) {
    const sc = subCounty(st.subCounty);
    const [u] = await db
      .insert(users)
      .values({
        email: st.email,
        fullName: st.fullName,
        role: 'student',
        staffOrRegNumber: st.regNo,
      })
      .returning();
    const [s] = await db
      .insert(students)
      .values({
        userId: u.id,
        registrationNumber: st.regNo,
        programme: st.programme,
        yearOfStudy: st.year,
        gender: st.gender,
        homeSubCounty: sc.name,
        homeLatitude: sc.latitude,
        homeLongitude: sc.longitude,
        previousResident: st.previousResident,
        feesCleared: st.feesCleared,
        conductCleared: st.conductCleared,
        phone: st.phone,
      })
      .returning();
    createdStudents.push({ student: s, user: u });
  }

  // 8. Historical Semester Applications & Allocations (for trend analytics)
  for (let i = 0; i < 4; i++) {
    const { student } = createdStudents[i];
    const dist = calculateStraightLineDistanceKm(student.homeLatitude, student.homeLongitude);
    const breakdown = computeApplicationScore({
      yearOfStudy: Math.max(1, student.yearOfStudy - 1),
      distanceKm: dist,
      previousResident: false,
      feesCleared: true,
      conductCleared: true,
      policy: activePolicy,
    });
    const [histApp] = await db
      .insert(applications)
      .values({
        applicationCode: `APP-2025-${String(i + 1).padStart(4, '0')}`,
        studentId: student.id,
        semesterId: pastSemester.id,
        preferredHallId: student.gender === 'Female' ? nymHall.id : gusHall.id,
        preferredRoomType: 'Double',
        distanceKm: dist,
        eligibilityStatus: 'Eligible',
        eligibilityNote: 'Cleared',
        status: 'Allocated',
        computedScore: breakdown.totalScore,
        scoreBreakdownJson: JSON.stringify(breakdown),
        policyVersionId: activePolicy.id,
        submittedAt: sixMonthsAgo,
      })
      .returning();

    const targetRoom = student.gender === 'Female' ? roomRows[1] : roomRows[5];
    await db.insert(allocations).values({
      allocationCode: `ALLOC-2025-${String(i + 1).padStart(4, '0')}`,
      applicationId: histApp.id,
      studentId: student.id,
      semesterId: pastSemester.id,
      hallId: targetRoom.hallId,
      roomId: targetRoom.id,
      bedSpace: i % 2 === 0 ? 'Bed A' : 'Bed B',
      allocationScore: breakdown.totalScore,
      status: 'Confirmed',
      allocatedAt: sixMonthsAgo,
      confirmationDeadline: fourMonthsAgo,
      confirmedAt: sixMonthsAgo,
    });
  }

  // 9. Active Semester Applications (mix of Allocated/Confirmed, Reserved, Submitted, Waitlisted, Ineligible)
  const activeSeeds = [
    { idx: 0, hallId: nymHall.id, roomType: 'Double', roommate: 'KSU/EDU/0118/2023', status: 'Allocated', allocStatus: 'Confirmed', roomIdx: 1, bed: 'Bed A' },
    { idx: 1, hallId: nymHall.id, roomType: 'Double', roommate: 'KSU/CIT/0042/2023', status: 'Allocated', allocStatus: 'Confirmed', roomIdx: 1, bed: 'Bed B' },
    { idx: 2, hallId: gusHall.id, roomType: 'Single', roommate: null, status: 'Allocated', allocStatus: 'Confirmed', roomIdx: 4, bed: 'Bed A' },
    { idx: 3, hallId: gusHall.id, roomType: 'Double', roommate: null, status: 'Allocated', allocStatus: 'Reserved', roomIdx: 5, bed: 'Bed A' },
    { idx: 4, hallId: lkvHall.id, roomType: 'Double', roommate: null, status: 'Allocated', allocStatus: 'Confirmed', roomIdx: 8, bed: 'Bed A' },
    { idx: 5, hallId: lkvHall.id, roomType: 'Double', roommate: null, status: 'Submitted', allocStatus: null, roomIdx: null, bed: null },
    { idx: 6, hallId: eldHall.id, roomType: 'Double', roommate: null, status: 'Submitted', allocStatus: null, roomIdx: null, bed: null },
    { idx: 7, hallId: gusHall.id, roomType: 'Shared', roommate: null, status: 'Submitted', allocStatus: null, roomIdx: null, bed: null },
    { idx: 9, hallId: gusHall.id, roomType: 'Double', roommate: null, status: 'Submitted', allocStatus: null, roomIdx: null, bed: null }, // Samuel Mutua - Ineligible (fees hold)
    { idx: 10, hallId: nymHall.id, roomType: 'Shared', roommate: null, status: 'Waitlisted', allocStatus: null, roomIdx: null, bed: null },
  ];

  const createdAllocations: Array<typeof allocations.$inferSelect> = [];

  for (let i = 0; i < activeSeeds.length; i++) {
    const item = activeSeeds[i];
    const { student, user } = createdStudents[item.idx];
    const dist = calculateStraightLineDistanceKm(student.homeLatitude, student.homeLongitude);
    const eligible = student.feesCleared && student.conductCleared;
    const breakdown = computeApplicationScore({
      yearOfStudy: student.yearOfStudy,
      distanceKm: dist,
      previousResident: student.previousResident,
      feesCleared: student.feesCleared,
      conductCleared: student.conductCleared,
      policy: activePolicy,
    });

    const [app] = await db
      .insert(applications)
      .values({
        applicationCode: `APP-2026-${String(i + 1).padStart(4, '0')}`,
        studentId: student.id,
        semesterId: activeSemester.id,
        preferredHallId: item.hallId,
        preferredRoomType: item.roomType,
        preferredRoommateRegNo: item.roommate,
        distanceKm: dist,
        eligibilityStatus: eligible ? 'Eligible' : 'Ineligible',
        eligibilityNote: eligible ? 'Cleared' : 'Pending fees clearance hold',
        status: item.status,
        computedScore: breakdown.totalScore,
        scoreBreakdownJson: JSON.stringify(breakdown),
        policyVersionId: activePolicy.id,
        submittedAt: new Date(openStart.getTime() + (i + 1) * 3600 * 1000),
      })
      .returning();

    if (item.allocStatus && item.roomIdx !== null && item.bed) {
      const targetRoom = roomRows[item.roomIdx];
      const deadline = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      const [alloc] = await db
        .insert(allocations)
        .values({
          allocationCode: `ALLOC-2026-${String(i + 1).padStart(4, '0')}`,
          applicationId: app.id,
          studentId: student.id,
          semesterId: activeSemester.id,
          hallId: targetRoom.hallId,
          roomId: targetRoom.id,
          bedSpace: item.bed,
          allocationScore: breakdown.totalScore,
          status: item.allocStatus,
          allocatedAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
          confirmationDeadline: deadline,
          confirmedAt: item.allocStatus === 'Confirmed' ? new Date(now.getTime() - 12 * 60 * 60 * 1000) : null,
        })
        .returning();
      createdAllocations.push(alloc);

      // Update room assignedGender for Mixed / occupied rooms
      await db
        .update(rooms)
        .set({ assignedGender: student.gender })
        .where(eqId(rooms.id, targetRoom.id));
    }

    if (item.status === 'Waitlisted') {
      await db.insert(waitingListEntries).values({
        semesterId: activeSemester.id,
        applicationId: app.id,
        studentId: student.id,
        rankPosition: 1,
        score: breakdown.totalScore,
        status: 'Waiting',
      });
    }

    if (item.idx === 3) {
      await db.insert(notifications).values({
        userId: user.id,
        title: 'Confirm Your Hostel Offer',
        message:
          'You have a reserved bed space in Gusii Hall (Room GUS-102, Bed A). Confirm within 48 hours before expiration.',
        category: 'Deadline',
      });
    }
  }

  // 10. Sample Transfer Request & Early Vacancy Request
  if (createdAllocations[3]) {
    // Mercy Wanjiku (idx 4, confirmed in LKV-101) requests transfer to NYM Single
    const mercyAlloc = createdAllocations[4];
    if (mercyAlloc) {
      await db.insert(transferRequests).values({
        requestCode: 'TRF-2026-0001',
        studentId: mercyAlloc.studentId,
        currentAllocationId: mercyAlloc.id,
        preferredHallId: nymHall.id,
        preferredRoomType: 'Single',
        reasonCategory: 'Accessibility',
        reason: 'Medical recommendation for ground-floor single quiet study access.',
        decision: 'Pending',
      });
    }
  }

  if (createdAllocations[2]) {
    // Brian Kiprop early vacancy request sample? Keep Brian confirmed, or put Kevin/etc. Let's leave Brian confirmed and add a sample inspection + damage record!
  }

  // 11. Room Inspections & Damage Record
  const [insp1] = await db
    .insert(roomConditionInspections)
    .values([
      {
        inspectionCode: 'INSP-2026-0001',
        roomId: roomRows[1].id, // NYM-102
        caretakerId: caretakerIds[0],
        semesterId: activeSemester.id,
        inspectionType: 'Pre-Occupation',
        conditionRating: 'Good',
        maintenanceStatus: 'None Required',
        notes: 'Freshly painted walls, twin study desks, wardrobes and window latches intact.',
      },
      {
        inspectionCode: 'INSP-2026-0002',
        roomId: roomRows[13].id, // ELD-204 Out of Service
        caretakerId: caretakerIds[0],
        semesterId: activeSemester.id,
        inspectionType: 'End-of-Semester',
        conditionRating: 'Damaged',
        maintenanceStatus: 'Requires Out-of-Service',
        notes: 'Roof plumbing leak damaged ceiling board and wardrobe hinges.',
        damageObservations: 'Water seepage along north wall; broken lock cylinder on door.',
      },
    ])
    .returning();

  const [, inspDamaged] = await db.select().from(roomConditionInspections);
  if (inspDamaged || insp1) {
    const dmgTarget = inspDamaged ?? insp1;
    await db.insert(damageRecords).values({
      damageCode: 'DMG-2026-0001',
      inspectionId: dmgTarget.id,
      roomId: dmgTarget.roomId,
      description: 'Broken door lock cylinder and ceiling board water damage in ELD-204.',
      severity: 'Severe',
      exportedToFinance: false,
    });
  }

  // 12. Initial Audit Logs
  await db.insert(auditLogs).values([
    {
      actorUserId: officerUser.id,
      actorEmail: officerUser.email,
      actorRole: 'accommodation_officer',
      action: 'SEMESTER_WINDOW_PUBLISHED',
      entityType: 'semesters',
      entityId: activeSemester.code,
      newValue: JSON.stringify({ isPublished: true, confirmationWindowHours: 72 }),
    },
    {
      actorUserId: officerUser.id,
      actorEmail: officerUser.email,
      actorRole: 'accommodation_officer',
      action: 'ROOM_SERVICE_STATUS_UPDATED',
      entityType: 'rooms',
      entityId: 'ELD-204',
      previousValue: JSON.stringify({ serviceStatus: 'In Service' }),
      newValue: JSON.stringify({ serviceStatus: 'Out of Service', reason: 'Plumbing & lock repair' }),
    },
  ]);

  // 13. Fee Receipts Sample
  if (createdStudents[9]) {
    await db.insert(feeReceipts).values([
      {
        receiptCode: 'RCP-2026-0001',
        studentId: createdStudents[9].student.id, // Samuel Mutua
        semesterId: activeSemester.id,
        transactionReference: 'MPESA-QGH829140X',
        amountPaid: 8000.0,
        paymentDate: '2026-10-02',
        paymentChannel: 'M-Pesa Paybill (400222)',
        status: 'Under Review',
        remarks: 'Hostel accommodation fee for 2026/2027 Semester 1 double room.',
      },
    ]);
  }

  // Notice: No unused imports
  void vacancyRequests;
}

function eqId(col: typeof rooms.id, val: number) {
  return eq(col, val);
}
