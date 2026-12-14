export type UserRole = 'student' | 'accommodation_officer' | 'caretaker';
export type Gender = 'Male' | 'Female';
export type HallGenderPolicy = 'Male' | 'Female' | 'Mixed';
export type RoomType = 'Single' | 'Double' | 'Shared';
export type ServiceStatus = 'In Service' | 'Out of Service';
export type ConditionRating = 'Good' | 'Fair' | 'Poor' | 'Damaged';
export type AllocationStatus =
  | 'Reserved'
  | 'Confirmed'
  | 'Expired'
  | 'Declined'
  | 'Cancelled'
  | 'Vacated';

export const KISII_UNIVERSITY_CAMPUS = {
  name: 'Kisii University Main Campus',
  latitude: -0.6915,
  longitude: 34.7775,
} as const;

export const KENYAN_SUB_COUNTIES: ReadonlyArray<{
  name: string;
  county: string;
  latitude: number;
  longitude: number;
}> = [
  { name: 'Kitutu Chache South', county: 'Kisii', latitude: -0.6805, longitude: 34.7667 },
  { name: 'Nyaribari Chache', county: 'Kisii', latitude: -0.7031, longitude: 34.7925 },
  { name: 'Bobasi', county: 'Kisii', latitude: -0.7833, longitude: 34.8167 },
  { name: 'Bonchari', county: 'Kisii', latitude: -0.6833, longitude: 34.6833 },
  { name: 'Nyamira South', county: 'Nyamira', latitude: -0.5633, longitude: 34.9358 },
  { name: 'Homa Bay Town', county: 'Homa Bay', latitude: -0.5273, longitude: 34.4571 },
  { name: 'Kisumu Central', county: 'Kisumu', latitude: -0.0917, longitude: 34.768 },
  { name: 'Nakuru Town East', county: 'Nakuru', latitude: -0.3031, longitude: 36.08 },
  { name: 'Eldoret / Ainabkoi', county: 'Uasin Gishu', latitude: 0.5143, longitude: 35.2698 },
  { name: 'Kakamega Central', county: 'Kakamega', latitude: 0.2827, longitude: 34.7519 },
  { name: 'Bungoma South', county: 'Bungoma', latitude: 0.5635, longitude: 34.5606 },
  { name: 'Kericho East', county: 'Kericho', latitude: -0.3689, longitude: 35.2863 },
  { name: 'Westlands', county: 'Nairobi', latitude: -1.2673, longitude: 36.811 },
  { name: 'Embakasi East', county: 'Nairobi', latitude: -1.3092, longitude: 36.9125 },
  { name: 'Thika Town', county: 'Kiambu', latitude: -1.0332, longitude: 37.0693 },
  { name: 'Nyeri Central', county: 'Nyeri', latitude: -0.4197, longitude: 36.9553 },
  { name: 'Machakos Town', county: 'Machakos', latitude: -1.5177, longitude: 37.2634 },
  { name: 'Mvita', county: 'Mombasa', latitude: -4.0435, longitude: 39.6682 },
  { name: 'Garissa Township', county: 'Garissa', latitude: -0.4532, longitude: 39.6461 },
  { name: 'Turkana Central', county: 'Turkana', latitude: 3.1166, longitude: 35.5966 },
];

export function calculateStraightLineDistanceKm(lat1: number, lon1: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(KISII_UNIVERSITY_CAMPUS.latitude - lat1);
  const dLon = toRad(KISII_UNIVERSITY_CAMPUS.longitude - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(KISII_UNIVERSITY_CAMPUS.latitude)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 10) / 10;
}

/**
 * Abstract base domain class representing an authenticated university actor.
 */
export abstract class UniversityUser {
  constructor(
    public readonly id: number,
    public readonly email: string,
    public readonly fullName: string,
    public readonly role: UserRole,
    public readonly identifier: string | null,
  ) {}

  abstract getPortalTitle(): string;
  abstract getPermittedCapabilities(): string[];

  canManageAllocations(): boolean {
    return false;
  }

  canRecordInspections(): boolean {
    return false;
  }

  canApplyForHostel(): boolean {
    return false;
  }
}

export class Student extends UniversityUser {
  constructor(
    id: number,
    email: string,
    fullName: string,
    public readonly registrationNumber: string,
    public readonly programme: string,
    public readonly yearOfStudy: number,
    public readonly gender: Gender,
    public readonly homeSubCounty: string,
    public readonly homeLatitude: number,
    public readonly homeLongitude: number,
    public readonly previousResident: boolean,
    public readonly feesCleared: boolean,
    public readonly conductCleared: boolean,
  ) {
    super(id, email, fullName, 'student', registrationNumber);
  }

  getPortalTitle(): string {
    return 'Student Accommodation Portal';
  }

  getPermittedCapabilities(): string[] {
    return [
      'view_windows',
      'submit_application',
      'respond_to_offer',
      'request_transfer',
      'request_vacancy',
      'view_own_history',
    ];
  }

  override canApplyForHostel(): boolean {
    return true;
  }

  isEligibleForAccommodation(): { eligible: boolean; reason: string } {
    if (!this.feesCleared && !this.conductCleared) {
      return { eligible: false, reason: 'Pending fees and conduct clearance holds' };
    }
    if (!this.feesCleared) {
      return { eligible: false, reason: 'Unresolved fees clearance hold' };
    }
    if (!this.conductCleared) {
      return { eligible: false, reason: 'Unresolved disciplinary conduct hold' };
    }
    return { eligible: true, reason: 'Fees and conduct cleared' };
  }

  getCampusDistanceKm(): number {
    return calculateStraightLineDistanceKm(this.homeLatitude, this.homeLongitude);
  }
}

export class Caretaker extends UniversityUser {
  constructor(
    id: number,
    email: string,
    fullName: string,
    public readonly staffNumber: string,
  ) {
    super(id, email, fullName, 'caretaker', staffNumber);
  }

  getPortalTitle(): string {
    return 'Caretaker Inspection Portal';
  }

  getPermittedCapabilities(): string[] {
    return [
      'view_assigned_halls',
      'view_room_occupancy',
      'record_inspection',
      'record_damage',
    ];
  }

  override canRecordInspections(): boolean {
    return true;
  }
}

export class AccommodationOfficer extends UniversityUser {
  constructor(
    id: number,
    email: string,
    fullName: string,
    public readonly staffNumber: string,
    public readonly title: string,
  ) {
    super(id, email, fullName, 'accommodation_officer', staffNumber);
  }

  getPortalTitle(): string {
    return 'Accommodation Officer Console';
  }

  getPermittedCapabilities(): string[] {
    return [
      'manage_semesters',
      'manage_halls_rooms',
      'configure_policies',
      'execute_allocation',
      'manage_waitlist',
      'decide_transfers',
      'confirm_vacancies',
      'toggle_room_service',
      'view_reports',
      'view_audit_logs',
      'manage_backups',
    ];
  }

  override canManageAllocations(): boolean {
    return true;
  }
}

export class Hall {
  constructor(
    public readonly id: number,
    public readonly code: string,
    public readonly name: string,
    public readonly genderPolicy: HallGenderPolicy,
    public readonly caretakerId: number | null,
    public readonly description: string,
  ) {}

  allowsGender(gender: Gender): boolean {
    return this.genderPolicy === 'Mixed' || this.genderPolicy === gender;
  }
}

export class Room {
  constructor(
    public readonly id: number,
    public readonly hallId: number,
    public readonly roomNumber: string,
    public readonly roomType: RoomType,
    public readonly capacity: number,
    public readonly serviceStatus: ServiceStatus,
    public readonly conditionRating: ConditionRating,
    public readonly assignedGender: Gender | null,
    public readonly activeOccupantCount: number,
  ) {}

  static capacityForType(roomType: RoomType): number {
    switch (roomType) {
      case 'Single':
        return 1;
      case 'Double':
        return 2;
      case 'Shared':
        return 4;
    }
  }

  getAvailableBedSpaces(): number {
    if (this.serviceStatus === 'Out of Service') return 0;
    return Math.max(0, this.capacity - this.activeOccupantCount);
  }

  canAccommodate(studentGender: Gender, hallPolicy: HallGenderPolicy, bedsNeeded = 1): boolean {
    if (this.serviceStatus !== 'In Service') return false;
    if (this.getAvailableBedSpaces() < bedsNeeded) return false;
    if (hallPolicy !== 'Mixed' && hallPolicy !== studentGender) return false;
    if (hallPolicy === 'Mixed' && this.assignedGender && this.assignedGender !== studentGender) {
      return false;
    }
    return true;
  }
}

export class Semester {
  constructor(
    public readonly id: number,
    public readonly code: string,
    public readonly name: string,
    public readonly applicationOpenAt: Date,
    public readonly applicationCloseAt: Date,
    public readonly confirmationWindowHours: number,
    public readonly isPublished: boolean,
    public readonly isActive: boolean,
  ) {}

  isApplicationWindowOpen(now = new Date()): boolean {
    return (
      this.isPublished &&
      this.isActive &&
      now.getTime() >= this.applicationOpenAt.getTime() &&
      now.getTime() <= this.applicationCloseAt.getTime()
    );
  }
}

export class AllocationPolicy {
  constructor(
    public readonly id: number,
    public readonly version: number,
    public readonly name: string,
    public readonly yearWeight: number,
    public readonly distanceWeight: number,
    public readonly previousResidenceWeight: number,
    public readonly clearanceWeight: number,
    public readonly confirmationHours: number,
  ) {
    AllocationPolicy.validateWeights(
      yearWeight,
      distanceWeight,
      previousResidenceWeight,
      clearanceWeight,
    );
  }

  static validateWeights(
    yearWeight: number,
    distanceWeight: number,
    previousResidenceWeight: number,
    clearanceWeight: number,
  ): void {
    const sum = yearWeight + distanceWeight + previousResidenceWeight + clearanceWeight;
    if (sum !== 100) {
      throw new Error(`Allocation policy weights must sum to exactly 100% (got ${sum}%).`);
    }
  }
}

export class Application {
  constructor(
    public readonly id: number,
    public readonly applicationCode: string,
    public readonly studentId: number,
    public readonly semesterId: number,
    public readonly preferredHallId: number,
    public readonly preferredRoomType: RoomType,
    public readonly preferredRoommateRegNo: string | null,
    public readonly distanceKm: number,
    public readonly eligibilityStatus: 'Eligible' | 'Ineligible',
    public readonly status: string,
    public readonly submittedAt: Date,
  ) {}
}

export class Allocation {
  constructor(
    public readonly id: number,
    public readonly allocationCode: string,
    public readonly studentId: number,
    public readonly semesterId: number,
    public readonly hallId: number,
    public readonly roomId: number,
    public readonly bedSpace: string,
    public readonly allocationScore: number,
    public readonly status: AllocationStatus,
    public readonly confirmationDeadline: Date,
  ) {}

  isExpired(now = new Date()): boolean {
    return this.status === 'Reserved' && now.getTime() > this.confirmationDeadline.getTime();
  }
}

export class WaitingListEntry {
  constructor(
    public readonly id: number,
    public readonly semesterId: number,
    public readonly applicationId: number,
    public readonly studentId: number,
    public readonly rankPosition: number,
    public readonly score: number,
    public readonly status: string,
  ) {}
}

export class TransferRequest {
  constructor(
    public readonly id: number,
    public readonly requestCode: string,
    public readonly studentId: number,
    public readonly currentAllocationId: number,
    public readonly preferredHallId: number,
    public readonly preferredRoomType: RoomType,
    public readonly reasonCategory: string,
    public readonly reason: string,
    public readonly decision: 'Pending' | 'Approved' | 'Declined',
  ) {}

  hasPriorityOverrideReason(): boolean {
    return ['Accessibility', 'Safety', 'Room Repair'].includes(this.reasonCategory);
  }
}

export class RoomConditionInspection {
  constructor(
    public readonly id: number,
    public readonly inspectionCode: string,
    public readonly roomId: number,
    public readonly caretakerId: number,
    public readonly conditionRating: ConditionRating,
    public readonly notes: string,
    public readonly damageObservations: string | null,
  ) {}
}

export class DamageRecord {
  constructor(
    public readonly id: number,
    public readonly damageCode: string,
    public readonly inspectionId: number,
    public readonly roomId: number,
    public readonly allocationId: number | null,
    public readonly description: string,
    public readonly severity: 'Minor' | 'Moderate' | 'Severe',
  ) {}
}
