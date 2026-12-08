import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { env } from "../config/env";
import { AppError } from "./error";

export type Role = "MEMBER" | "HEAD";

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new AppError(401, "UNAUTHENTICATED", "Login required");
  }

  let userId: number;
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET);
    if (typeof payload === "string" || !payload.sub) throw new Error("bad payload");
    userId = Number(payload.sub);
  } catch {
    throw new AppError(401, "INVALID_TOKEN", "Invalid or expired token");
  }

  // The token proves identity; the database is the truth for role and center.
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, "INVALID_TOKEN", "Invalid or expired token");

  req.user = { id: user.id, role: user.role, centerId: user.centerId };
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new AppError(403, "FORBIDDEN", "You are not allowed to do this");
    }
    next();
  };