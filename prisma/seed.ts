import { PrismaClient, ZoneType } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

const INITIAL_CAMPUS_ZONES: Array<{
  code: string;
  nameEn: string;
  nameBn: string;
  type: ZoneType;
  sortOrder: number;
}> = [
  {
    code: "AC-1",
    nameEn: "Academic Building 1",
    nameBn: "একাডেমিক ভবন ১",
    type: "ACADEMIC",
    sortOrder: 1,
  },
  {
    code: "AC-2",
    nameEn: "Academic Building 2",
    nameBn: "একাডেমিক ভবন ২",
    type: "ACADEMIC",
    sortOrder: 2,
  },
  {
    code: "AC-3",
    nameEn: "Academic Building 3",
    nameBn: "একাডেমিক ভবন ৩",
    type: "ACADEMIC",
    sortOrder: 3,
  },
  {
    code: "AD",
    nameEn: "Administration Building",
    nameBn: "প্রশাসনিক ভবন",
    type: "ADMINISTRATION",
    sortOrder: 4,
  },
  {
    code: "HALL-M1",
    nameEn: "Male Hall 1",
    nameBn: "ছাত্র হল ১",
    type: "HALL",
    sortOrder: 5,
  },
  {
    code: "HALL-M2",
    nameEn: "Male Hall 2",
    nameBn: "ছাত্র হল ২",
    type: "HALL",
    sortOrder: 6,
  },
  {
    code: "HALL-F1",
    nameEn: "Female Hall 1",
    nameBn: "ছাত্রী হল ১",
    type: "HALL",
    sortOrder: 7,
  },
  {
    code: "CANTEEN",
    nameEn: "Campus Canteen",
    nameBn: "ক্যাম্পাস ক্যান্টিন",
    type: "COMMON",
    sortOrder: 8,
  },
  {
    code: "LIBRARY",
    nameEn: "Central Library",
    nameBn: "কেন্দ্রীয় লাইব্রেরি",
    type: "COMMON",
    sortOrder: 9,
  },
  {
    code: "GROUND",
    nameEn: "Campus Ground & Main Gate",
    nameBn: "মাঠ ও প্রধান ফটক",
    type: "COMMON",
    sortOrder: 10,
  },
];

async function main() {
  for (const zone of INITIAL_CAMPUS_ZONES) {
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
