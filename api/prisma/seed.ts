import {
  LetterStatus,
  Prisma,
  PrismaClient,
  Role,
  ValidationMode,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function writeSampleAwardLetterSvg(
  uploadDir: string,
  fileName: string,
  data: {
    trackingCode: string;
    borrowerFullName: string;
    vendor: string;
    awardDate: string;
    totalAmount: string;
  },
) {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="540" viewBox="0 0 760 540">
  <rect width="760" height="540" fill="#ffffff" />
  <rect x="24" y="24" width="712" height="492" rx="8" fill="#f8fafc" stroke="#1e3a8a" stroke-width="2" />
  <rect x="24" y="24" width="712" height="82" rx="8" fill="#1e3a8a" />
  <text x="52" y="64" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">OFFICIAL LOAN AWARD LETTER</text>
  <text x="52" y="90" font-family="Arial, sans-serif" font-size="13" fill="#dbeafe">Reference: ${escapeXml(data.trackingCode)}</text>

  <text x="52" y="152" font-family="Arial, sans-serif" font-size="14" fill="#475569">This letter confirms the approved loan award under the terms below:</text>

  <rect x="52" y="178" width="656" height="224" rx="6" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />

  <text x="76" y="218" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#475569">BORROWER FULL NAME</text>
  <text x="76" y="244" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#0f172a">${escapeXml(data.borrowerFullName)}</text>

  <text x="76" y="286" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#475569">VENDOR / INSTITUTION</text>
  <text x="76" y="312" font-family="Arial, sans-serif" font-size="19" font-weight="bold" fill="#0f172a">${escapeXml(data.vendor)}</text>

  <text x="76" y="356" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#475569">AWARD DATE</text>
  <text x="76" y="382" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#0f172a">${escapeXml(data.awardDate)}</text>

  <text x="410" y="356" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#475569">TOTAL AWARD AMOUNT</text>
  <text x="410" y="382" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#1d4ed8">KES ${escapeXml(data.totalAmount)}</text>

  <text x="52" y="454" font-family="Arial, sans-serif" font-size="13" fill="#475569">Authorized Signatory: Credit Operations Board</text>
  <rect x="530" y="428" width="160" height="44" rx="6" fill="#eff6ff" stroke="#2563eb" stroke-dasharray="4 3" />
  <text x="610" y="455" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1d4ed8">OFFICIAL STAMP</text>
</svg>`;
  fs.writeFileSync(path.join(uploadDir, fileName), svg, 'utf8');
}

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@loanaward.dev' },
    update: {},
    create: {
      name: 'Jacob Muema (Admin)',
      email: 'superadmin@loanaward.dev',
      passwordHash,
      role: Role.SUPER_ADMIN,
      isActive: true,
    },
  });

  const clerk = await prisma.user.upsert({
    where: { email: 'clerk@loanaward.dev' },
    update: {},
    create: {
      name: 'Grace Wambui (Data Entry)',
      email: 'clerk@loanaward.dev',
      passwordHash,
      role: Role.DATA_ENTRY_CLERK,
      isActive: true,
      createdById: superAdmin.id,
    },
  });

  const validator = await prisma.user.upsert({
    where: { email: 'validator@loanaward.dev' },
    update: {},
    create: {
      name: 'Brian Otieno (Validator)',
      email: 'validator@loanaward.dev',
      passwordHash,
      role: Role.VALIDATOR,
      isActive: true,
      createdById: superAdmin.id,
    },
  });

  const finalValidator = await prisma.user.upsert({
    where: { email: 'finalvalidator@loanaward.dev' },
    update: {},
    create: {
      name: 'Amina Hassan (3rd & Final)',
      email: 'finalvalidator@loanaward.dev',
      passwordHash,
      role: Role.FINAL_VALIDATOR,
      isActive: true,
      createdById: superAdmin.id,
    },
  });

  const existingLetters = await prisma.loanAwardLetter.count();
  if (existingLetters === 0) {
    // 1. Uploaded by Admin -> ready for Data Entry Clerk
    const doc1 = 'seed-letter-1.svg';
    writeSampleAwardLetterSvg(uploadDir, doc1, {
      trackingCode: 'LAL-20261205-A101',
      borrowerFullName: 'Mercy Njeri Kamau',
      vendor: 'University of Nairobi',
      awardDate: '2026-12-01',
      totalAmount: '85000.00',
    });
    const l1 = await prisma.loanAwardLetter.create({
      data: {
        trackingCode: 'LAL-20261205-A101',
        title: 'Mercy Kamau — UoN Tuition Award',
        status: LetterStatus.PENDING_DATA_ENTRY,
        uploadedById: superAdmin.id,
        documentPath: doc1,
        documentName: 'mercy-kamau-award.svg',
        documentMimeType: 'image/svg+xml',
      },
    });
    await prisma.validationLog.create({
      data: {
        letterId: l1.id,
        actorId: superAdmin.id,
        action: 'DOCUMENT_UPLOADED',
        details: { trackingCode: l1.trackingCode, seeded: true },
      },
    });

    // 2. Data Entry done by Clerk -> ready for Validator to blind-type & match
    const doc2 = 'seed-letter-2.svg';
    writeSampleAwardLetterSvg(uploadDir, doc2, {
      trackingCode: 'LAL-20261205-B202',
      borrowerFullName: 'Alice Wanjiru Mwangi',
      vendor: 'Equity Education Trust',
      awardDate: '2026-12-03',
      totalAmount: '95000.00',
    });
    const l2 = await prisma.loanAwardLetter.create({
      data: {
        trackingCode: 'LAL-20261205-B202',
        title: 'Alice Mwangi — Equity Award',
        status: LetterStatus.PENDING_VALIDATION,
        uploadedById: superAdmin.id,
        documentPath: doc2,
        documentName: 'alice-mwangi-award.svg',
        documentMimeType: 'image/svg+xml',
      },
    });
    await prisma.letterEntry.create({
      data: {
        letterId: l2.id,
        passNumber: 1,
        enteredById: clerk.id,
        borrowerFullName: 'Alice Wanjiru Mwangi',
        vendor: 'Equity Education Trust',
        awardDate: new Date('2026-12-03T00:00:00.000Z'),
        totalAmount: new Prisma.Decimal('95000.00'),
      },
    });
    await prisma.validationLog.createMany({
      data: [
        {
          letterId: l2.id,
          actorId: superAdmin.id,
          action: 'DOCUMENT_UPLOADED',
          details: { trackingCode: l2.trackingCode, seeded: true },
        },
        {
          letterId: l2.id,
          actorId: clerk.id,
          action: 'DATA_ENTRY_SUBMITTED',
          details: { trackingCode: l2.trackingCode, seeded: true },
        },
      ],
    });

    // 3. Mismatch between Clerk & Validator -> routed to 3rd & Final Validator
    const doc3 = 'seed-letter-3.svg';
    writeSampleAwardLetterSvg(uploadDir, doc3, {
      trackingCode: 'LAL-20261205-M303',
      borrowerFullName: 'Daniel Kiprop Cheruiyot',
      vendor: 'Kenyatta University',
      awardDate: '2026-11-28',
      totalAmount: '120000.00',
    });
    const l3 = await prisma.loanAwardLetter.create({
      data: {
        trackingCode: 'LAL-20261205-M303',
        title: 'Daniel Cheruiyot — KU Award',
        status: LetterStatus.PENDING_FINAL_VALIDATION,
        uploadedById: superAdmin.id,
        documentPath: doc3,
        documentName: 'daniel-cheruiyot-award.svg',
        documentMimeType: 'image/svg+xml',
      },
    });
    await prisma.letterEntry.createMany({
      data: [
        {
          letterId: l3.id,
          passNumber: 1,
          enteredById: clerk.id,
          borrowerFullName: 'Daniel Kiprop Cheruiyot',
          vendor: 'Kenyatta University',
          awardDate: new Date('2026-11-28T00:00:00.000Z'),
          totalAmount: new Prisma.Decimal('120000.00'),
        },
        {
          letterId: l3.id,
          passNumber: 2,
          enteredById: validator.id,
          borrowerFullName: 'DANIEL KIPROP CHERUIYOT',
          vendor: 'kenyatta university',
          awardDate: new Date('2026-11-28T00:00:00.000Z'),
          totalAmount: new Prisma.Decimal('12000.00'),
        },
      ],
    });
    await prisma.validationLog.createMany({
      data: [
        {
          letterId: l3.id,
          actorId: superAdmin.id,
          action: 'DOCUMENT_UPLOADED',
          details: { trackingCode: l3.trackingCode, seeded: true },
        },
        {
          letterId: l3.id,
          actorId: clerk.id,
          action: 'DATA_ENTRY_SUBMITTED',
          details: { seeded: true },
        },
        {
          letterId: l3.id,
          actorId: validator.id,
          action: 'MISMATCH_ROUTED_TO_FINAL',
          details: { mismatchedFields: ['totalAmount'], seeded: true },
        },
      ],
    });

    // 4. Auto-matched at Step 2 -> Validated directly without 3rd validator
    const doc4 = 'seed-letter-4.svg';
    writeSampleAwardLetterSvg(uploadDir, doc4, {
      trackingCode: 'LAL-20261205-V404',
      borrowerFullName: 'Faith Muthoni Njoroge',
      vendor: 'JKUAT Engineering Fund',
      awardDate: '2026-11-20',
      totalAmount: '64500.00',
    });
    const l4 = await prisma.loanAwardLetter.create({
      data: {
        trackingCode: 'LAL-20261205-V404',
        title: 'Faith Njoroge — JKUAT Award',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
        uploadedById: superAdmin.id,
        documentPath: doc4,
        documentName: 'faith-njoroge-award.svg',
        documentMimeType: 'image/svg+xml',
        finalBorrowerName: 'Faith Muthoni Njoroge',
        finalVendor: 'JKUAT Engineering Fund',
        finalAwardDate: new Date('2026-11-20T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('64500.00'),
        validatedAt: new Date(),
      },
    });
    await prisma.letterEntry.createMany({
      data: [
        {
          letterId: l4.id,
          passNumber: 1,
          enteredById: clerk.id,
          borrowerFullName: 'Faith Muthoni Njoroge',
          vendor: 'JKUAT Engineering Fund',
          awardDate: new Date('2026-11-20T00:00:00.000Z'),
          totalAmount: new Prisma.Decimal('64500.00'),
        },
        {
          letterId: l4.id,
          passNumber: 2,
          enteredById: validator.id,
          borrowerFullName: 'FAITH MUTHONI NJOROGE',
          vendor: 'jkuat engineering fund',
          awardDate: new Date('2026-11-20T00:00:00.000Z'),
          totalAmount: new Prisma.Decimal('64500.00'),
        },
      ],
    });
    await prisma.validationLog.createMany({
      data: [
        {
          letterId: l4.id,
          actorId: superAdmin.id,
          action: 'DOCUMENT_UPLOADED',
          details: { seeded: true },
        },
        {
          letterId: l4.id,
          actorId: clerk.id,
          action: 'DATA_ENTRY_SUBMITTED',
          details: { seeded: true },
        },
        {
          letterId: l4.id,
          actorId: validator.id,
          action: 'VALIDATION_MATCHED',
          details: { allMatched: true, seeded: true },
        },
      ],
    });
  }

  console.log('Seeded users:', {
    superAdmin: superAdmin.email,
    clerk: clerk.email,
    validator: validator.email,
    finalValidator: finalValidator.email,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
