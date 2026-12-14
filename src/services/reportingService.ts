import { eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  allocations,
  applications,
  halls,
  roomConditionInspections,
  rooms,
  semesters,
  students,
  users,
  waitingListEntries,
} from '../db/schema.ts';

export async function getSystemAnalytics(semesterIdParam?: number) {
  const allSemesters = await db.select().from(semesters);
  const activeSemester =
    (semesterIdParam ? allSemesters.find((s) => s.id === semesterIdParam) : undefined) ??
    allSemesters.find((s) => s.isActive) ??
    allSemesters[0] ??
    null;

  const [allHalls, allRooms, allInspections] = await Promise.all([
    db.select().from(halls),
    db.select().from(rooms),
    db.select().from(roomConditionInspections),
  ]);

  const semesterId = activeSemester?.id ?? 0;
  const [semAllocations, semApplications, semWaitlist] = semesterId
    ? await Promise.all([
        db.select().from(allocations).where(eq(allocations.semesterId, semesterId)),
        db.select().from(applications).where(eq(applications.semesterId, semesterId)),
        db.select().from(waitingListEntries).where(eq(waitingListEntries.semesterId, semesterId)),
      ])
    : [[], [], []];

  const confirmedAllocations = semAllocations.filter((a) => a.status === 'Confirmed');
  const reservedAllocations = semAllocations.filter((a) => a.status === 'Reserved');
  const activeHoldAllocations = semAllocations.filter(
    (a) => a.status === 'Confirmed' || a.status === 'Reserved',
  );

  const inServiceRooms = allRooms.filter((r) => r.serviceStatus === 'In Service');
  const outOfServiceRooms = allRooms.filter((r) => r.serviceStatus === 'Out of Service');

  const totalBedCapacity = inServiceRooms.reduce((sum, r) => sum + r.capacity, 0);
  const occupiedBeds = confirmedAllocations.length;
  const reservedBeds = reservedAllocations.length;
  const availableBedSpaces = Math.max(0, totalBedCapacity - activeHoldAllocations.length);

  const pendingApplications = semApplications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Ranked',
  ).length;
  const waitingListCount = semWaitlist.filter((w) => w.status === 'Waiting').length;

  // Hall breakdown
  const occupancyByHall = allHalls.map((hall) => {
    const hallRooms = allRooms.filter((r) => r.hallId === hall.id);
    const hallInService = hallRooms.filter((r) => r.serviceStatus === 'In Service');
    const capacity = hallInService.reduce((sum, r) => sum + r.capacity, 0);
    const confirmed = confirmedAllocations.filter((a) => a.hallId === hall.id).length;
    const reserved = reservedAllocations.filter((a) => a.hallId === hall.id).length;
    const available = Math.max(0, capacity - confirmed - reserved);
    return {
      hallId: hall.id,
      hallCode: hall.code,
      hallName: hall.name,
      genderPolicy: hall.genderPolicy,
      totalRooms: hallRooms.length,
      outOfServiceRooms: hallRooms.length - hallInService.length,
      capacity,
      confirmed,
      reserved,
      available,
      occupancyRate: capacity > 0 ? Math.round(((confirmed + reserved) / capacity) * 100) : 0,
    };
  });

  // Allocation status distribution
  const statusKeys = ['Confirmed', 'Reserved', 'Expired', 'Declined', 'Cancelled', 'Vacated'];
  const allocationStatusDistribution = statusKeys.map((status) => ({
    status,
    count: semAllocations.filter((a) => a.status === status).length,
  }));

  // Room condition distribution
  const conditionKeys = ['Good', 'Fair', 'Poor', 'Damaged'];
  const roomConditionDistribution = conditionKeys.map((condition) => ({
    condition,
    count: allRooms.filter((r) => r.conditionRating === condition).length,
  }));

  // Application trends by semester
  const allApps = await db.select().from(applications);
  const allAllocs = await db.select().from(allocations);
  const applicationTrendsBySemester = allSemesters.map((sem) => ({
    semesterCode: sem.code,
    semesterName: sem.name,
    applications: allApps.filter((a) => a.semesterId === sem.id).length,
    confirmed: allAllocs.filter((a) => a.semesterId === sem.id && a.status === 'Confirmed').length,
  }));

  const waitingListStats = {
    waiting: semWaitlist.filter((w) => w.status === 'Waiting').length,
    offered: semWaitlist.filter((w) => w.status === 'Offered').length,
    converted: semWaitlist.filter((w) => w.status === 'Converted').length,
    expired: semWaitlist.filter((w) => w.status === 'Expired').length,
    averageScore:
      semWaitlist.length > 0
        ? Math.round((semWaitlist.reduce((s, w) => s + w.score, 0) / semWaitlist.length) * 10) / 10
        : 0,
  };

  return {
    activeSemester,
    kpis: {
      totalHalls: allHalls.length,
      totalRooms: allRooms.length,
      totalBedCapacity,
      occupiedBedSpaces: occupiedBeds,
      reservedBedSpaces: reservedBeds,
      availableBedSpaces,
      pendingApplications,
      confirmedAllocations: confirmedAllocations.length,
      pendingConfirmations: reservedAllocations.length,
      waitingListStudents: waitingListCount,
      roomsOutOfService: outOfServiceRooms.length,
      totalInspections: allInspections.length,
    },
    occupancyByHall,
    allocationStatusDistribution,
    roomConditionDistribution,
    applicationTrendsBySemester,
    waitingListStats,
  };
}

export async function generateReportDataset(reportType: string, semesterId?: number) {
  const analytics = await getSystemAnalytics(semesterId);
  const semId = analytics.activeSemester?.id ?? 0;

  if (reportType === 'hall-occupancy' || reportType === 'end-of-semester') {
    return {
      title:
        reportType === 'end-of-semester'
          ? `End-of-Semester Occupancy Report (${analytics.activeSemester?.code ?? 'Current'})`
          : 'Hall Occupancy Summary Report',
      columns: [
        'Hall Code',
        'Hall Name',
        'Gender Policy',
        'Rooms',
        'Out of Service',
        'Bed Capacity',
        'Confirmed Occupied',
        'Reserved Unconfirmed',
        'Available Beds',
        'Utilization %',
      ],
      rows: analytics.occupancyByHall.map((h) => [
        h.hallCode,
        h.hallName,
        h.genderPolicy,
        h.totalRooms,
        h.outOfServiceRooms,
        h.capacity,
        h.confirmed,
        h.reserved,
        h.available,
        `${h.occupancyRate}%`,
      ]),
    };
  }

  if (reportType === 'room-occupancy' || reportType === 'available-beds') {
    const allRooms = await db
      .select({ room: rooms, hall: halls })
      .from(rooms)
      .innerJoin(halls, eq(rooms.hallId, halls.id));
    const activeAllocs = semId
      ? await db
          .select()
          .from(allocations)
          .where(
            inArray(allocations.status, ['Confirmed', 'Reserved']),
          )
      : [];
    const semActive = activeAllocs.filter((a) => a.semesterId === semId);

    const rows = allRooms
      .map(({ room, hall }) => {
        const confirmed = semActive.filter((a) => a.roomId === room.id && a.status === 'Confirmed').length;
        const reserved = semActive.filter((a) => a.roomId === room.id && a.status === 'Reserved').length;
        const avail =
          room.serviceStatus === 'Out of Service'
            ? 0
            : Math.max(0, room.capacity - confirmed - reserved);
        return {
          hallName: hall.name,
          roomNumber: room.roomNumber,
          roomType: room.roomType,
          serviceStatus: room.serviceStatus,
          condition: room.conditionRating,
          capacity: room.capacity,
          confirmed,
          reserved,
          avail,
        };
      })
      .filter((r) => (reportType === 'available-beds' ? r.avail > 0 : true));

    return {
      title:
        reportType === 'available-beds'
          ? 'Available Bed Spaces Inventory'
          : 'Detailed Room Occupancy Report',
      columns: [
        'Hall',
        'Room',
        'Type',
        'Service Status',
        'Condition',
        'Capacity',
        'Confirmed',
        'Reserved',
        'Available Beds',
      ],
      rows: rows.map((r) => [
        r.hallName,
        r.roomNumber,
        r.roomType,
        r.serviceStatus,
        r.condition,
        r.capacity,
        r.confirmed,
        r.reserved,
        r.avail,
      ]),
    };
  }

  if (reportType === 'allocation-status' || reportType === 'pending-confirmations') {
    const rows = semId
      ? await db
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
      : [];
    const filtered =
      reportType === 'pending-confirmations'
        ? rows.filter((r) => r.alloc.status === 'Reserved')
        : rows;

    return {
      title:
        reportType === 'pending-confirmations'
          ? 'Pending Allocation Confirmations Report'
          : 'Allocation Status Distribution Report',
      columns: [
        'Allocation ID',
        'Reg No.',
        'Student Name',
        'Hall',
        'Room',
        'Bed',
        'Score',
        'Status',
        'Confirmation Deadline',
      ],
      rows: filtered.map((r) => [
        r.alloc.allocationCode,
        r.student.registrationNumber,
        r.user.fullName,
        r.hall.name,
        r.room.roomNumber,
        r.alloc.bedSpace,
        r.alloc.allocationScore,
        r.alloc.status,
        r.alloc.confirmationDeadline.toISOString().slice(0, 16).replace('T', ' '),
      ]),
    };
  }

  if (reportType === 'unallocated-students') {
    const appRows = semId
      ? await db
          .select({ app: applications, student: students, user: users, hall: halls })
          .from(applications)
          .innerJoin(students, eq(applications.studentId, students.id))
          .innerJoin(users, eq(students.userId, users.id))
          .innerJoin(halls, eq(applications.preferredHallId, halls.id))
          .where(eq(applications.semesterId, semId))
      : [];
    const filtered = appRows.filter((r) => r.app.status !== 'Allocated');
    return {
      title: 'Unallocated & Waiting-List Students Report',
      columns: [
        'Application ID',
        'Reg No.',
        'Student Name',
        'Year',
        'Distance (km)',
        'Preferred Hall',
        'Eligibility',
        'Score',
        'Application Status',
      ],
      rows: filtered.map((r) => [
        r.app.applicationCode,
        r.student.registrationNumber,
        r.user.fullName,
        `Year ${r.student.yearOfStudy}`,
        r.app.distanceKm,
        r.hall.name,
        r.app.eligibilityStatus,
        r.app.computedScore ?? 'Pending',
        r.app.status,
      ]),
    };
  }

  // Room inspection history
  const inspRows = await db
    .select({ insp: roomConditionInspections, room: rooms, hall: halls })
    .from(roomConditionInspections)
    .innerJoin(rooms, eq(roomConditionInspections.roomId, rooms.id))
    .innerJoin(halls, eq(rooms.hallId, halls.id));

  return {
    title: 'Room Inspection & Condition History Report',
    columns: [
      'Inspection ID',
      'Hall',
      'Room',
      'Type',
      'Condition Rating',
      'Maintenance Status',
      'Notes',
      'Inspected At',
    ],
    rows: inspRows.map((r) => [
      r.insp.inspectionCode,
      r.hall.name,
      r.room.roomNumber,
      r.insp.inspectionType,
      r.insp.conditionRating,
      r.insp.maintenanceStatus,
      r.insp.notes,
      r.insp.inspectedAt.toISOString().slice(0, 16).replace('T', ' '),
    ]),
  };
}
