import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LetterStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Loan Award Dual Validation API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdUserIds: number[] = [];
  const createdLetterIds: number[] = [];

  let superAdminToken: string;
  let clerkToken: string;
  let validatorToken: string;
  let finalValidatorToken: string;
  let validatorUserId: number;

  const uniqueSuffix = Date.now();
  const superAdminEmail = `e2e-admin-${uniqueSuffix}@loanaward.test`;
  const clerkEmail = `e2e-clerk-${uniqueSuffix}@loanaward.test`;
  const validatorEmail = `e2e-validator-${uniqueSuffix}@loanaward.test`;
  const finalValidatorEmail = `e2e-final-${uniqueSuffix}@loanaward.test`;

  const samplePngBuffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    const passwordHash = await bcrypt.hash('password123', 10);
    const superAdmin = await prisma.user.create({
      data: {
        name: 'E2E Super Admin',
        email: superAdminEmail,
        passwordHash,
        role: Role.SUPER_ADMIN,
        isActive: true,
      },
    });
    createdUserIds.push(superAdmin.id);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: superAdminEmail, password: 'password123' })
      .expect(201);

    superAdminToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    if (createdLetterIds.length > 0) {
      await prisma.loanAwardLetter.deleteMany({
        where: { id: { in: createdLetterIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app.close();
  });

  it('rejects unauthenticated access to protected routes with 401', async () => {
    await request(app.getHttpServer()).get('/letters').expect(401);
    await request(app.getHttpServer()).get('/users').expect(401);
  });

  it('allows SUPER_ADMIN to provision clerk, validator, and final validator accounts and blocks non-admins (403)', async () => {
    const c = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'E2E Clerk',
        email: clerkEmail,
        password: 'password123',
        role: Role.DATA_ENTRY_CLERK,
      })
      .expect(201);
    createdUserIds.push(c.body.id);

    const v = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'E2E Validator',
        email: validatorEmail,
        password: 'password123',
        role: Role.VALIDATOR,
      })
      .expect(201);
    createdUserIds.push(v.body.id);
    validatorUserId = v.body.id;

    const fv = await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'E2E Final Validator',
        email: finalValidatorEmail,
        password: 'password123',
        role: Role.FINAL_VALIDATOR,
      })
      .expect(201);
    createdUserIds.push(fv.body.id);

    clerkToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: clerkEmail, password: 'password123' })
        .expect(201)
    ).body.accessToken;

    validatorToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: validatorEmail, password: 'password123' })
        .expect(201)
    ).body.accessToken;

    finalValidatorToken = (
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: finalValidatorEmail, password: 'password123' })
        .expect(201)
    ).body.accessToken;

    // Clerks cannot create users or upload admin letters
    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        name: 'Unauthorized',
        email: 'nope@test.dev',
        password: 'password123',
        role: Role.DATA_ENTRY_CLERK,
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/letters')
      .set('Authorization', `Bearer ${clerkToken}`)
      .attach('document', samplePngBuffer, 'award.png')
      .expect(403);
  });

  it('auto-validates when Validator matches Clerk case-insensitively (never routes to 3rd validator)', async () => {
    const uploadRes = await request(app.getHttpServer())
      .post('/letters')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .field('title', 'Mary Ochieng Award')
      .attach('document', samplePngBuffer, 'mary-award.png')
      .expect(201);

    const letterId = uploadRes.body.id;
    createdLetterIds.push(letterId);
    expect(uploadRes.body.status).toBe(LetterStatus.PENDING_DATA_ENTRY);
    expect(uploadRes.body.hasDocument).toBe(true);

    // Invalid data entry rejected with 400
    await request(app.getHttpServer())
      .post(`/letters/${letterId}/data-entry`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        borrowerFullName: '   ',
        vendor: 'Vendor X',
        awardDate: 'bad-date',
        totalAmount: -10,
      })
      .expect(400);

    // Clerk enters fields
    const dataEntryRes = await request(app.getHttpServer())
      .post(`/letters/${letterId}/data-entry`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        borrowerFullName: 'Mary Atieno Ochieng',
        vendor: 'Strathmore University',
        awardDate: '2026-12-03',
        totalAmount: 95000,
      })
      .expect(201);
    expect(dataEntryRes.body.status).toBe(LetterStatus.PENDING_VALIDATION);

    // Validator sees blindMode = true and empty entries before validating
    const peekRes = await request(app.getHttpServer())
      .get(`/letters/${letterId}`)
      .set('Authorization', `Bearer ${validatorToken}`)
      .expect(200);
    expect(peekRes.body.blindMode).toBe(true);
    expect(peekRes.body.entries).toEqual([]);

    // Validator types uppercase/lowercase variant -> matches all 4 -> VALIDATED directly!
    const valRes = await request(app.getHttpServer())
      .post(`/letters/${letterId}/validate`)
      .set('Authorization', `Bearer ${validatorToken}`)
      .send({
        borrowerFullName: 'MARY ATIENO OCHIENG',
        vendor: 'strathmore university',
        awardDate: '2026-12-03',
        totalAmount: 95000.0,
      })
      .expect(201);

    expect(valRes.body.comparison.allMatched).toBe(true);
    expect(valRes.body.letter.status).toBe(LetterStatus.VALIDATED);
    expect(valRes.body.comparison.fieldResults.borrowerFullName.status).toBe(
      'MATCH',
    );
  });

  it('routes mismatched Validator entry to 3rd & Final Validator and enforces role & 3-user rules', async () => {
    const uploadRes = await request(app.getHttpServer())
      .post('/letters')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .field('title', 'Samuel Ndiritu Award')
      .attach('document', samplePngBuffer, 'samuel-award.png')
      .expect(201);

    const letterId = uploadRes.body.id;
    createdLetterIds.push(letterId);

    await request(app.getHttpServer())
      .post(`/letters/${letterId}/data-entry`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        borrowerFullName: 'Samuel Mwangi Ndiritu',
        vendor: 'Kenya Commercial Bank',
        awardDate: '2026-12-04',
        totalAmount: 140000,
      })
      .expect(201);

    const valRes = await request(app.getHttpServer())
      .post(`/letters/${letterId}/validate`)
      .set('Authorization', `Bearer ${validatorToken}`)
      .send({
        borrowerFullName: 'SAMUEL MWANGI NDIRITU',
        vendor: 'Kenya Commercial Bank',
        awardDate: '2026-12-04',
        totalAmount: 14000,
      })
      .expect(201);

    expect(valRes.body.comparison.allMatched).toBe(false);
    expect(valRes.body.comparison.mismatchedFields).toEqual(['totalAmount']);
    expect(valRes.body.letter.status).toBe(
      LetterStatus.PENDING_FINAL_VALIDATION,
    );

    // Clerk cannot finalize (403); Step 2 Validator cannot finalize same record (403)
    await request(app.getHttpServer())
      .post(`/letters/${letterId}/final-validate`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        decision: 'APPROVE',
        borrowerFullName: 'Samuel Mwangi Ndiritu',
        vendor: 'Kenya Commercial Bank',
        awardDate: '2026-12-04',
        totalAmount: 140000,
      })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/letters/${letterId}/final-validate`)
      .set('Authorization', `Bearer ${validatorToken}`)
      .send({
        decision: 'APPROVE',
        borrowerFullName: 'Samuel Mwangi Ndiritu',
        vendor: 'Kenya Commercial Bank',
        awardDate: '2026-12-04',
        totalAmount: 140000,
      })
      .expect(403);

    // 3rd & Final Validator approves
    const finalRes = await request(app.getHttpServer())
      .post(`/letters/${letterId}/final-validate`)
      .set('Authorization', `Bearer ${finalValidatorToken}`)
      .send({
        decision: 'APPROVE',
        borrowerFullName: 'Samuel Mwangi Ndiritu',
        vendor: 'Kenya Commercial Bank',
        awardDate: '2026-12-04',
        totalAmount: 140000,
        comment: 'Confirmed 140,000.00 against source scan.',
      })
      .expect(201);

    expect(finalRes.body.status).toBe(LetterStatus.VALIDATED);
    expect(finalRes.body.finalTotalAmount).toBe('140000.00');
  });

  it('serves operational analytics and CSV export to SUPER_ADMIN / FINAL_VALIDATOR and blocks clerks/validators (403)', async () => {
    await request(app.getHttpServer())
      .get('/letters/analytics')
      .set('Authorization', `Bearer ${clerkToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/letters/export')
      .set('Authorization', `Bearer ${validatorToken}`)
      .expect(403);

    const analyticsRes = await request(app.getHttpServer())
      .get('/letters/analytics')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(analyticsRes.body.summary).toBeDefined();
    expect(analyticsRes.body.fieldMismatchBreakdown).toHaveLength(4);

    const exportRes = await request(app.getHttpServer())
      .get('/letters/export?status=VALIDATED')
      .set('Authorization', `Bearer ${finalValidatorToken}`)
      .expect(200);

    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.text).toContain('Tracking Code,Title,Status');

    const queueRes = await request(app.getHttpServer())
      .get('/letters/queue-counts')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    expect(queueRes.body).toEqual(
      expect.objectContaining({
        total: expect.any(Number),
        validated: expect.any(Number),
        pendingDataEntry: expect.any(Number),
      }),
    );
  });

  it('allows 3rd & Final Validator to reject an escalated letter with a required reason', async () => {
    const uploadRes = await request(app.getHttpServer())
      .post('/letters')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .field('title', 'Reject Flow Test')
      .attach('document', samplePngBuffer, 'reject-test.png')
      .expect(201);

    const letterId = uploadRes.body.id;
    createdLetterIds.push(letterId);

    await request(app.getHttpServer())
      .post(`/letters/${letterId}/data-entry`)
      .set('Authorization', `Bearer ${clerkToken}`)
      .send({
        borrowerFullName: 'Grace Njeri',
        vendor: 'HELB',
        awardDate: '2026-12-04',
        totalAmount: 45000,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/letters/${letterId}/validate`)
      .set('Authorization', `Bearer ${validatorToken}`)
      .send({
        borrowerFullName: 'Grace Njeri',
        vendor: 'HELB',
        awardDate: '2026-12-04',
        totalAmount: 4500,
      })
      .expect(201);

    // Reject without reason fails 400
    await request(app.getHttpServer())
      .post(`/letters/${letterId}/final-validate`)
      .set('Authorization', `Bearer ${finalValidatorToken}`)
      .send({ decision: 'REJECT', comment: '   ' })
      .expect(400);

    const rejectRes = await request(app.getHttpServer())
      .post(`/letters/${letterId}/final-validate`)
      .set('Authorization', `Bearer ${finalValidatorToken}`)
      .send({ decision: 'REJECT', comment: 'Illegible scan amount' })
      .expect(201);

    expect(rejectRes.body.status).toBe(LetterStatus.REJECTED);
    expect(rejectRes.body.finalValidatorNotes).toBe('Illegible scan amount');
  });

  it('blocks deactivated users from logging in', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${validatorUserId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ isActive: false })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: validatorEmail, password: 'password123' })
      .expect(401);
  });
});
