import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from './error-handler.js';

export const ROLE_VALUES = ['admin', 'annotator', 'reviewer'] as const;

export type AuthenticatedRole = (typeof ROLE_VALUES)[number];
export type RequestRole = AuthenticatedRole | 'anonymous';

export interface RequestUser {
  role: RequestRole;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: RequestUser;
    }
  }
}

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function isAuthenticatedRole(value: string | undefined): value is AuthenticatedRole {
  return ROLE_VALUES.includes(value as AuthenticatedRole);
}

export const parseIdentity: RequestHandler = (req: Request, _res: Response, next: NextFunction): void => {
  const roleHeader = firstHeaderValue(req.headers['x-user-role']);
  const usernameHeader = firstHeaderValue(req.headers['x-username']);

  if (isAuthenticatedRole(roleHeader) && usernameHeader?.trim()) {
    req.user = {
      role: roleHeader,
      username: usernameHeader.trim(),
    };
    next();
    return;
  }

  req.user = {
    role: 'anonymous',
    username: 'demo',
  };
  next();
};

export function requireRole(...roles: AuthenticatedRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;

    if (user?.role === 'anonymous') {
      next(new AppError(400, 'Session required'));
      return;
    }

    if (user === undefined || !roles.includes(user.role)) {
      next(new AppError(403, 'Forbidden'));
      return;
    }

    next();
  };
}
