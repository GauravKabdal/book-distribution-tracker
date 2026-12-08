import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../common/error";
import type { CreateInput, ListQuery } from "./distributions.schema";

type Actor = NonNullable<Express.Request["user"]>;

const distributionInclude = {
  user: { select: { id: true, name: true } },
  items: {
    include: { book: { select: { id: true, titleEn: true, titleHi: true } } },
  },
} satisfies Prisma.DistributionInclude;

// THE visibility rule, in one place: heads see their center, members see only their own.
// Every read (and later, approve/edit) goes through this.
function scopeWhere(actor: Actor): Prisma.DistributionWhereInput {
  return actor.role === "HEAD" ? { centerId: actor.centerId } : { userId: actor.id };
}

export async function createDistribution(actor: Actor, input: CreateInput) {
  const targetUserId = input.userId ?? actor.id;
  const onBehalf = targetUserId !== actor.id;

  if (onBehalf && actor.role !== "HEAD") {
    throw new AppError(403, "FORBIDDEN", "Only a center head can enter records for others");
  }

  // the person must exist AND be in the actor's center
  const target = await prisma.user.findFirst({
    where: { id: targetUserId, centerId: actor.centerId },
  });
  if (!target) throw new AppError(404, "USER_NOT_FOUND", "User not found");

  const bookIds = input.items.map((i) => i.bookId);
  const books = await prisma.book.findMany({
    where: { id: { in: bookIds }, active: true },
    select: { id: true },
  });
  if (books.length !== bookIds.length) {
    throw new AppError(400, "INVALID_BOOK", "One or more books do not exist or are inactive");
  }

  const approvedNow = actor.role === "HEAD";

  // all writes succeed together or none do
  return prisma.$transaction(async (tx) => {
    const created = await tx.distribution.create({
      data: {
        userId: target.id,
        centerId: actor.centerId,
        date: new Date(input.date),
        amountSubmitted: input.amountSubmitted,
        note: input.note,
        createdById: actor.id,
        status: approvedNow ? "APPROVED" : "SUBMITTED",
        approvedById: approvedNow ? actor.id : null,
        approvedAt: approvedNow ? new Date() : null,
        items: { create: input.items },
      },
      include: distributionInclude,
    });

    await tx.auditLog.create({
      data: {
        entity: "Distribution",
        entityId: created.id,
        action: "CREATE",
        actorId: actor.id,
        after: {
          userId: target.id,
          date: input.date,
          status: created.status,
          amountSubmitted: input.amountSubmitted,
          items: input.items,
        },
      },
    });

    if (!approvedNow) {
      const heads = await tx.user.findMany({
        where: { centerId: actor.centerId, role: "HEAD" },
        select: { id: true },
      });
      await tx.notification.createMany({
        data: heads.map((h) => ({
          userId: h.id,
          type: "DISTRIBUTION_SUBMITTED",
          payload: { distributionId: created.id, memberName: target.name, date: input.date },
        })),
      });
    } else if (onBehalf) {
      await tx.notification.create({
        data: {
          userId: target.id,
          type: "DISTRIBUTION_ADDED_BY_HEAD",
          payload: { distributionId: created.id, date: input.date },
        },
      });
    }

    return created;
  });
}

export async function listDistributions(actor: Actor, q: ListQuery) {
  const where: Prisma.DistributionWhereInput = { ...scopeWhere(actor) };
  if (q.status) where.status = q.status;
  if (q.userId && actor.role === "HEAD") where.userId = q.userId; // members can't widen their scope
  if (q.from || q.to) {
    where.date = {
      gte: q.from ? new Date(q.from) : undefined,
      lte: q.to ? new Date(q.to) : undefined,
    };
  }

  const [total, data] = await prisma.$transaction([
    prisma.distribution.count({ where }),
    prisma.distribution.findMany({
      where,
      include: distributionInclude,
      orderBy: [{ date: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);

  return { data, page: q.page, pageSize: q.pageSize, total };
}

export async function getDistribution(actor: Actor, id: number) {
  const found = await prisma.distribution.findFirst({
    where: { id, ...scopeWhere(actor) },
    include: distributionInclude,
  });
  // 404, not 403: don't reveal that someone else's record exists
  if (!found) throw new AppError(404, "DISTRIBUTION_NOT_FOUND", "Record not found");
  return found;
}

export async function deleteDistribution(actor: Actor, id: number) {
  // scopeWhere means members can only find their own records, heads their center's
  const existing = await prisma.distribution.findFirst({
    where: { id, ...scopeWhere(actor) },
    include: { items: true },
  });
  if (!existing) throw new AppError(404, "DISTRIBUTION_NOT_FOUND", "Record not found");

  if (existing.status === "APPROVED") {
    throw new AppError(409, "DISTRIBUTION_APPROVED", "Approved records cannot be deleted");
  }

  await prisma.$transaction(async (tx) => {
    // The status check is part of the delete itself. If the head approves this
    // record a millisecond before we delete, count will be 0 and we stop.
    const result = await tx.distribution.deleteMany({
      where: { id, status: { in: ["SUBMITTED", "REJECTED"] } },
    });
    if (result.count === 0) {
      throw new AppError(409, "DISTRIBUTION_APPROVED", "Approved records cannot be deleted");
    }

    await tx.auditLog.create({
      data: {
        entity: "Distribution",
        entityId: id,
        action: "DELETE",
        actorId: actor.id,
        before: {
          userId: existing.userId,
          date: existing.date.toISOString().slice(0, 10),
          status: existing.status,
          amountSubmitted: existing.amountSubmitted,
          items: existing.items.map((i) => ({ bookId: i.bookId, quantity: i.quantity })),
        },
      },
    });

    // remove the head's "new submission" notification for a record that no longer exists
    await tx.notification.deleteMany({
      where: {
        type: "DISTRIBUTION_SUBMITTED",
        payload: { path: ["distributionId"], equals: id },
      },
    });
  });
}