export type UserRole = 'student' | 'accommodation_officer' | 'caretaker';

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuthMeResponse {
  user: {
    id: number;
    email: string;
    fullName: string;
    role: UserRole;
    identifier: string | null;
  };
  portalTitle: string;
  capabilities: string[];
  student: StudentRecord | null;
  caretaker: CaretakerRecord | null;
  officer: { id: number; staffNumber: string; title: string } | null;
  notifications: NotificationItem[];
}

export interface DirectoryEntry {
  email: string;
  fullName: string;
  role: UserRole;
  identifier: string | null;
  activated: boolean;
}

export interface BootstrapStatus {
  officerClaimed: boolean;
  envBootstrapConfigured: boolean;
  adminEmail: string;
  adminAccountId: string | null;
  activeSemester: SemesterRecord | null;
  directory: DirectoryEntry[];
}

export interface StudentRecord {
  id: number;
  userId: number;
  registrationNumber: string;
  programme: string;
  yearOfStudy: number;
  gender: 'Male' | 'Female';
  homeSubCounty: string;
  homeLatitude: number;
  homeLongitude: number;
  previousResident: boolean;
  feesCleared: boolean;
  conductCleared: boolean;
  phone: string | null;
  fullName?: string;
  email?: string;
  activated?: boolean;
  distanceKm?: number;
}

export interface CaretakerRecord {
  id: number;
  userId: number;
  fullName?: string;
  email?: string;
  staffNumber: string;
  officePhone: string | null;
  shiftSchedule: string | null;
}

export interface SemesterRecord {
  id: number;
  code: string;
  name: string;
  applicationOpenAt: string;
  applicationCloseAt: string;
  confirmationWindowHours: number;
  isPublished: boolean;
  isActive: boolean;
  archivedAt: string | null;
  isWindowCurrentlyOpen?: boolean;
}

export interface HallRecord {
  id: number;
  code: string;
  name: string;
  genderPolicy: 'Male' | 'Female' | 'Mixed';
  caretakerId: number | null;
  description: string;
  totalRooms?: number;
  capacity?: number;
  availableBeds?: number;
  roomTypes?: string[];
}

export interface RoomRecord {
  id: number;
  hallId: number;
  hallName?: string;
  roomNumber: string;
  floor: number;
  roomType: 'Single' | 'Double' | 'Shared';
  capacity: number;
  serviceStatus: 'In Service' | 'Out of Service';
  conditionRating: 'Good' | 'Fair' | 'Poor' | 'Damaged';
  assignedGender: string | null;
  confirmedCount?: number;
  reservedCount?: number;
  availableBeds?: number;
  occupants?: Array<{
    allocationId: number;
    allocationCode: string;
    bedSpace: string;
    status: string;
    studentName: string;
    registrationNumber: string;
  }>;
}

export interface AllocationPolicyRecord {
  id: number;
  version: number;
  name: string;
  yearWeight: number;
  distanceWeight: number;
  previousResidenceWeight: number;
  clearanceWeight: number;
  confirmationHours: number;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
}

export interface ApplicationRecord {
  id: number;
  applicationCode: string;
  studentId: number;
  semesterId: number;
  semesterName?: string;
  semesterCode?: string;
  preferredHallId: number;
  preferredHallName?: string;
  preferredRoomType: string;
  preferredRoommateRegNo: string | null;
  distanceKm: number;
  eligibilityStatus: string;
  eligibilityNote: string | null;
  status: string;
  computedScore: number | null;
  scoreBreakdownJson: string | null;
  submittedAt: string;
}

export interface AllocationRecord {
  id: number;
  allocationCode: string;
  applicationId: number;
  studentId: number;
  studentName?: string;
  registrationNumber?: string;
  gender?: string;
  semesterId: number;
  semesterName?: string;
  semesterCode?: string;
  hallId: number;
  hallName?: string;
  roomId: number;
  roomNumber?: string;
  roomType?: string;
  bedSpace: string;
  allocationScore: number;
  status: 'Reserved' | 'Confirmed' | 'Expired' | 'Declined' | 'Cancelled' | 'Vacated';
  allocatedAt: string;
  confirmationDeadline: string;
  confirmedAt: string | null;
  vacatedAt: string | null;
}

export interface TransferRequestRecord {
  id: number;
  requestCode: string;
  studentId: number;
  studentName?: string;
  registrationNumber?: string;
  currentAllocationId: number;
  currentAllocationCode?: string;
  preferredHallId: number;
  preferredHallName?: string;
  preferredRoomType: string;
  reasonCategory: string;
  reason: string;
  decision: 'Pending' | 'Approved' | 'Declined';
  officerNotes: string | null;
  requestedAt: string;
  decidedAt: string | null;
}

export interface VacancyRequestRecord {
  id: number;
  requestCode: string;
  studentId: number;
  studentName?: string;
  registrationNumber?: string;
  allocationId: number;
  allocationCode?: string;
  hallName?: string;
  roomNumber?: string;
  bedSpace?: string;
  requestedVacateDate: string;
  reason: string;
  status: 'Pending' | 'Confirmed' | 'Declined';
  officerNotes: string | null;
  requestedAt: string;
  confirmedAt: string | null;
}

export interface InspectionRecord {
  id: number;
  inspectionCode: string;
  roomId: number;
  roomNumber?: string;
  hallName?: string;
  caretakerName?: string;
  inspectionType: string;
  conditionRating: 'Good' | 'Fair' | 'Poor' | 'Damaged';
  maintenanceStatus: string;
  notes: string;
  damageObservations: string | null;
  evidenceRef: string | null;
  inspectedAt: string;
}

export interface DamageRecordItem {
  id: number;
  damageCode: string;
  inspectionId: number;
  roomId: number;
  roomNumber?: string;
  hallName?: string;
  allocationId: number | null;
  description: string;
  severity: string;
  exportedToFinance: boolean;
  recordedAt: string;
}

export interface FeeReceiptRecord {
  id: number;
  receiptCode: string;
  studentId: number;
  studentName?: string;
  registrationNumber?: string;
  programme?: string;
  semesterId: number | null;
  semesterCode?: string;
  semesterName?: string;
  transactionReference: string;
  amountPaid: number;
  paymentDate: string;
  paymentChannel: string;
  receiptImageRef: string | null;
  status: 'Under Review' | 'Verified' | 'Rejected';
  remarks: string | null;
  officerNotes: string | null;
  verifiedByUserId: number | null;
  verifiedByName?: string;
  verifiedAt: string | null;
  createdAt: string;
}

export interface OfficerDashboardPayload {
  analytics: {
    activeSemester: SemesterRecord | null;
    kpis: {
      totalHalls: number;
      totalRooms: number;
      totalBedCapacity: number;
      occupiedBedSpaces: number;
      reservedBedSpaces: number;
      availableBedSpaces: number;
      pendingApplications: number;
      confirmedAllocations: number;
      pendingConfirmations: number;
      waitingListStudents: number;
      roomsOutOfService: number;
      totalInspections: number;
    };
    occupancyByHall: Array<{
      hallId: number;
      hallCode: string;
      hallName: string;
      genderPolicy: string;
      totalRooms: number;
      outOfServiceRooms: number;
      capacity: number;
      confirmed: number;
      reserved: number;
      available: number;
      occupancyRate: number;
    }>;
    allocationStatusDistribution: Array<{ status: string; count: number }>;
    roomConditionDistribution: Array<{ condition: string; count: number }>;
    applicationTrendsBySemester: Array<{
      semesterCode: string;
      semesterName: string;
      applications: number;
      confirmed: number;
    }>;
    waitingListStats: {
      waiting: number;
      offered: number;
      converted: number;
      expired: number;
      averageScore: number;
    };
  };
  semesters: SemesterRecord[];
  policies: AllocationPolicyRecord[];
  halls: HallRecord[];
  rooms: RoomRecord[];
  caretakers: CaretakerRecord[];
  students: StudentRecord[];
  rankedApplications: Array<{
    applicationId: number;
    applicationCode: string;
    studentId: number;
    registrationNumber: string;
    studentName: string;
    gender: string;
    programme: string;
    yearOfStudy: number;
    homeSubCounty: string;
    distanceKm: number;
    previousResident: boolean;
    feesCleared: boolean;
    conductCleared: boolean;
    eligible: boolean;
    eligibilityNote: string;
    preferredHallName: string;
    preferredRoomType: string;
    preferredRoommateRegNo: string | null;
    status: string;
    submittedAt: string;
    breakdown: {
      yearScore: number;
      distanceScore: number;
      previousResidenceScore: number;
      clearanceScore: number;
      totalScore: number;
      policyVersion: number;
    };
  }>;
  allocations: AllocationRecord[];
  waitingList: Array<{
    id: number;
    rankPosition: number;
    score: number;
    status: string;
    studentName: string;
    registrationNumber: string;
    gender: string;
    preferredHallName: string;
    preferredRoomType: string;
  }>;
  transfers: TransferRequestRecord[];
  vacancies: VacancyRequestRecord[];
  inspections: InspectionRecord[];
  damages: DamageRecordItem[];
  feeReceipts: FeeReceiptRecord[];
  auditLogs: Array<{
    id: number;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    previousValue: string | null;
    newValue: string | null;
    createdAt: string;
  }>;
  backups: Array<{
    id: number;
    backupCode: string;
    backupType: string;
    recordCounts: string;
    createdAt: string;
  }>;
}
