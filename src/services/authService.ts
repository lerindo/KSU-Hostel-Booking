import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { accommodationOfficers, caretakers, students, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  AccommodationOfficer,
  Caretaker,
  Student,
  UniversityUser,
  type Gender,
  type UserRole,
} from '../domain/models.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env['SESSION_SECRET'] || EPHEMERAL_SESSION_SECRET;
}

export interface PortalTokenPayload {
  userId: number;
  email: string;
  role: UserRole;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHex, 'hex');
  if (derivedBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

export function issuePortalToken(payload: Omit<PortalTokenPayload, 'exp'>): string {
  const fullPayload: PortalTokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `ksu.${encoded}.${signature}`;
}

export function verifyPortalToken(token: string): PortalTokenPayload | null {
  if (!token.startsWith('ksu.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PortalTokenPayload;
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export interface HydratedAuthUser {
  user: typeof users.$inferSelect;
  domainActor: UniversityUser;
  student: typeof students.$inferSelect | null;
  caretaker: typeof caretakers.$inferSelect | null;
  officer: typeof accommodationOfficers.$inferSelect | null;
}

export async function hydrateUserById(userId: number): Promise<HydratedAuthUser | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !user.isActive) return null;

  const [student] =
    user.role === 'student'
      ? await db.select().from(students).where(eq(students.userId, user.id))
      : [null];
  const [caretaker] =
    user.role === 'caretaker'
      ? await db.select().from(caretakers).where(eq(caretakers.userId, user.id))
      : [null];
  const [officer] =
    user.role === 'accommodation_officer'
      ? await db
          .select()
          .from(accommodationOfficers)
          .where(eq(accommodationOfficers.userId, user.id))
      : [null];

  let domainActor: UniversityUser;
  if (user.role === 'student' && student) {
    domainActor = new Student(
      user.id,
      user.email,
      user.fullName,
      student.registrationNumber,
      student.programme,
      student.yearOfStudy,
      student.gender as Gender,
      student.homeSubCounty,
      student.homeLatitude,
      student.homeLongitude,
      student.previousResident,
      student.feesCleared,
      student.conductCleared,
    );
  } else if (user.role === 'caretaker' && caretaker) {
    domainActor = new Caretaker(user.id, user.email, user.fullName, caretaker.staffNumber);
  } else {
    domainActor = new AccommodationOfficer(
      user.id,
      user.email,
      user.fullName,
      officer?.staffNumber ?? user.staffOrRegNumber ?? `KSU/AO/${user.id}`,
      officer?.title ?? 'Accommodation Officer',
    );
  }

  return {
    user,
    domainActor,
    student: student ?? null,
    caretaker: caretaker ?? null,
    officer: officer ?? null,
  };
}

export async function resolveBearerToken(token: string): Promise<HydratedAuthUser | null> {
  // 1. Check signed portal token (for scrypt password-based sessions)
  if (token.startsWith('ksu.')) {
    const payload = verifyPortalToken(token);
    if (!payload) return null;
    return hydrateUserById(payload.userId);
  }

  // 2. Check Firebase ID token (for Google University SSO)
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (err) {
    console.warn('Firebase ID token verification failed:', err instanceof Error ? err.message : err);
    return null;
  }

  const email = (decoded.email ?? '').toLowerCase().trim();
  if (!email) return null;

  // Match existing user by uid or email
  const byUid = await db.select().from(users).where(eq(users.uid, decoded.uid));
  if (byUid[0]) {
    return hydrateUserById(byUid[0].id);
  }

  const byEmail = await db.select().from(users).where(eq(users.email, email));
  if (byEmail[0]) {
    const [updated] = await db
      .update(users)
      .set({ uid: decoded.uid, updatedAt: new Date() })
      .where(eq(users.id, byEmail[0].id))
      .returning();
    return hydrateUserById(updated.id);
  }

  // If user does not exist yet, auto-provision as student
  const uniqueSuffix = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;
  const [created] = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      fullName: decoded.name || email.split('@')[0],
      role: 'student',
      staffOrRegNumber: `KSU/REG/${uniqueSuffix}`,
    })
    .returning();

  await db.insert(students).values({
    userId: created.id,
    registrationNumber: `KSU/REG/${created.id}`,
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

  return hydrateUserById(created.id);
}
