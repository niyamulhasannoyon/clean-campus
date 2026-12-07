import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { DEFAULT_CAMPUS_ZONES } from "../lib/default-zones";

const prisma = new PrismaClient();

async function main() {
  for (const zone of DEFAULT_CAMPUS_ZONES) {
    await prisma.campusZone.upsert({
      where: { code: zone.code },
      update: {
        nameEn: zone.nameEn,
        nameBn: zone.nameBn,
        type: zone.type,
        sortOrder: zone.sortOrder,
        isActive: true,
      },
      create: {
        code: zone.code,
        nameEn: zone.nameEn,
        nameBn: zone.nameBn,
        type: zone.type,
        sortOrder: zone.sortOrder,
        isActive: true,
      },
    });
  }

  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL ?? "admin@cleancampus.bd"
  ).toLowerCase();
  const adminPhone = process.env.SEED_ADMIN_PHONE ?? "01700000000";
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? "CleanCampus@Admin2026";
  const passwordHash = await hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: "ADMIN",
      fullName: "Clean Campus Admin",
      departmentOrHall: "Administration Building (AD)",
    },
    create: {
      fullName: "Clean Campus Admin",
      phone: adminPhone,
      email: adminEmail,
      departmentOrHall: "Administration Building (AD)",
      studentOrStaffId: "ADMIN-001",
      passwordHash,
      role: "ADMIN",
    },
  });

  console.log("Seeded CampusZone rows and default Admin account.");
}

main()
  .catch((error) => {
    console.error("Seed error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
