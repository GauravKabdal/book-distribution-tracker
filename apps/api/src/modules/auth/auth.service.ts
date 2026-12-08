import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { AppError } from "../../common/error";

const TOKEN_TTL = "7d";

// Compared against when the phone isn't registered, so response time
// doesn't reveal which phone numbers exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function toPublicUser(user: {
  id: number;
  name: string;
  phone: string;
  role: string;
  preferredLanguage: string;
  pledgedBooks: number;
  centerId: number;
}) {
  // pick fields explicitly so passwordHash can never leak
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    pledgedBooks: user.pledgedBooks,
    centerId: user.centerId,
  };
}

export async function login(phone: string, password: string) {
  const user = await prisma.user.findUnique({ where: { phone } });
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !passwordOk) {
    // same message for "no such phone" and "wrong password"
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid phone or password");
  }

  const token = jwt.sign({}, env.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: TOKEN_TTL,
  });

  return { token, user: toPublicUser(user) };
}

export async function getMe(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toPublicUser(user);
}