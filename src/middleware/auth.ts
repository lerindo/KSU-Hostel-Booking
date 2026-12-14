import type { NextFunction, Request, Response } from 'express';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { resolveBearerToken, type HydratedAuthUser } from '../services/authService.ts';
import type { UserRole } from '../domain/models.ts';

export interface AuthRequest extends Request {
  authUser?: HydratedAuthUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Empty token.' });
    return;
  }

  try {
    await ensureDatabaseSeeded();
    const hydrated = await resolveBearerToken(token);
    if (!hydrated) {
      res.status(401).json({
        error:
          'Session invalid or expired. Please sign in again.',
      });
      return;
    }
    req.authUser = hydrated;
    next();
  } catch (err) {
    console.error('Authentication verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.authUser?.user.role as UserRole | undefined;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: `Access denied. This action requires one of: ${allowedRoles.join(', ')}.`,
      });
      return;
    }
    next();
  };
};
