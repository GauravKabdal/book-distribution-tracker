import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // wipe in dependency order so the seed can be re-run
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.distributionItem.deleteMany();
  await prisma.distribution.deleteMany();
  await prisma.book.deleteMany();
  await prisma.user.deleteMany();
  await prisma.center.deleteMany();

  const passwordHash = await bcrypt.hash("password123", 10); // dev only

  const center = await prisma.center.create({ data: { name: "Indraprastha Bace" } });

  const head = await prisma.user.create({
    data: { name: "Radha Sundar Madhav Das", phone: "9873458932", passwordHash, role: "HEAD", centerId: center.id },
  });

  const [m1, m2, m3] = await Promise.all(
    [
      { name: "Bir Abhimanyu Das", phone: "9580808792", pledgedBooks: 51 },
      { name: "Gaurav Kabdal", phone: "9773928021", pledgedBooks: 100 },
      { name: "Pumang Kumar", phone: "8527090923", pledgedBooks: 51 },
    ].map((m) =>
      prisma.user.create({ data: { ...m, passwordHash, role: "MEMBER", centerId: center.id } })
    )
  );

  const bookData = [
   { titleEn: "Bhagavad Gita", titleHi: "भगवद्गीता" },
{ titleEn: "Srimad Bhagavatam", titleHi: "श्रीमद्भागवतम्" },
{ titleEn: "Krsna", titleHi: "कृष्ण" },
   
  ];
  const books = await Promise.all(bookData.map((b) => prisma.book.create({ data: b })));

  // one approved, one waiting for approval
  await prisma.distribution.create({
    data: {
      userId: m1.id,
      centerId: center.id,
      date: new Date("2026-12-01"),
      status: "APPROVED",
      amountSubmitted: 1500,
      createdById: m1.id,
      approvedById: head.id,
      approvedAt: new Date(),
      items: {
        create: [
          { bookId: books[0].id, quantity: 10 },
          { bookId: books[1].id, quantity: 5 },
        ],
      },
    },
  });

  await prisma.distribution.create({
    data: {
      userId: m2.id,
      centerId: center.id,
      date: new Date("2026-12-03"),
      status: "SUBMITTED",
      amountSubmitted: 800,
      createdById: m2.id,
      items: { create: [{ bookId: books[0].id, quantity: 8 }] },
    },
  });

  console.log("Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());