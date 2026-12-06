import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { LetterStatus, Prisma, Role, ValidationMode } from '@prisma/client';
import { LettersService } from './letters.service';

describe('LettersService', () => {
  let service: LettersService;
  let prismaMock: any;

  const mockEntry1 = {
    id: 1,
    letterId: 10,
    passNumber: 1,
    enteredById: 101,
    borrowerFullName: 'Alice Wanjiru',
    vendor: 'Equity Bank Foundation',
    awardDate: new Date('2026-12-01T00:00:00.000Z'),
    totalAmount: new Prisma.Decimal('50000.00'),
    createdAt: new Date(),
    enteredBy: {
      id: 101,
      name: 'Clerk 1',
      email: 'clerk@test.dev',
      role: Role.DATA_ENTRY_CLERK,
    },
  };

  beforeEach(() => {
    prismaMock = {
      loanAwardLetter: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        groupBy: jest.fn(),
        count: jest.fn(),
      },
      letterEntry: {
        create: jest.fn(),
      },
      validationLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prismaMock)),
    };

    service = new LettersService(prismaMock);
  });

  it('requires an attached file when Admin uploads a letter', async () => {
    await expect(service.uploadLetter({}, 1, undefined)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('records data entry by clerk and transitions status to PENDING_VALIDATION', async () => {
    prismaMock.loanAwardLetter.findUnique
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_DATA_ENTRY,
        entries: [],
      })
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_VALIDATION,
        entries: [mockEntry1],
        logs: [],
      });

    const result = await service.submitDataEntry(
      10,
      {
        borrowerFullName: 'Alice Wanjiru',
        vendor: 'Equity Bank Foundation',
        awardDate: '2026-12-01',
        totalAmount: 50000,
      },
      101,
    );

    expect(result.status).toBe(LetterStatus.PENDING_VALIDATION);
    expect(prismaMock.loanAwardLetter.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { status: LetterStatus.PENDING_VALIDATION },
    });
  });

  it('prevents the same user from validating their own data entry', async () => {
    prismaMock.loanAwardLetter.findUnique.mockResolvedValue({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.PENDING_VALIDATION,
      entries: [mockEntry1],
    });

    await expect(
      service.submitValidation(
        10,
        {
          borrowerFullName: 'Alice Wanjiru',
          vendor: 'Equity Bank Foundation',
          awardDate: '2026-12-01',
          totalAmount: 50000,
        },
        101,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('auto-validates when Validator matches Data Entry case-insensitively (no 3rd validator needed)', async () => {
    prismaMock.loanAwardLetter.findUnique
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_VALIDATION,
        entries: [mockEntry1],
      })
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
        finalBorrowerName: 'Alice Wanjiru',
        finalVendor: 'Equity Bank Foundation',
        finalAwardDate: new Date('2026-12-01T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('50000.00'),
        entries: [
          mockEntry1,
          {
            ...mockEntry1,
            id: 2,
            passNumber: 2,
            enteredById: 102,
            borrowerFullName: 'ALICE WANJIRU',
            vendor: 'equity bank foundation',
          },
        ],
        logs: [],
      });

    const result = await service.submitValidation(
      10,
      {
        borrowerFullName: 'ALICE WANJIRU',
        vendor: 'equity bank foundation',
        awardDate: '2026-12-01',
        totalAmount: 50000,
      },
      102,
    );

    expect(result.comparison.allMatched).toBe(true);
    expect(prismaMock.loanAwardLetter.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: expect.objectContaining({
          status: LetterStatus.VALIDATED,
          validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
        }),
      }),
    );
  });

  it('routes to 3rd final validator when Validator entry mismatches Data Entry', async () => {
    prismaMock.loanAwardLetter.findUnique
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_VALIDATION,
        entries: [mockEntry1],
      })
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_FINAL_VALIDATION,
        entries: [
          mockEntry1,
          {
            ...mockEntry1,
            id: 2,
            passNumber: 2,
            enteredById: 102,
            totalAmount: new Prisma.Decimal('5000.00'),
          },
        ],
        logs: [],
      });

    const result = await service.submitValidation(
      10,
      {
        borrowerFullName: 'ALICE WANJIRU',
        vendor: 'Equity Bank Foundation',
        awardDate: '2026-12-01',
        totalAmount: 5000,
      },
      102,
    );

    expect(result.comparison.allMatched).toBe(false);
    expect(result.comparison.mismatchedFields).toEqual(['totalAmount']);
    expect(prismaMock.loanAwardLetter.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: { status: LetterStatus.PENDING_FINAL_VALIDATION },
      }),
    );
  });

  it('rejects validation if letter is already validated', async () => {
    prismaMock.loanAwardLetter.findUnique.mockResolvedValue({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.VALIDATED,
      entries: [mockEntry1],
    });

    await expect(
      service.submitValidation(
        10,
        {
          borrowerFullName: 'Alice Wanjiru',
          vendor: 'Equity Bank Foundation',
          awardDate: '2026-12-01',
          totalAmount: 50000,
        },
        102,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents clerk or Step 2 validator from acting as 3rd final validator', async () => {
    prismaMock.loanAwardLetter.findUnique.mockResolvedValue({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.PENDING_FINAL_VALIDATION,
      entries: [
        mockEntry1,
        { ...mockEntry1, id: 2, passNumber: 2, enteredById: 102 },
      ],
    });

    await expect(
      service.submitFinalValidation(
        10,
        {
          decision: 'APPROVE',
          borrowerFullName: 'Alice Wanjiru',
          vendor: 'Equity Bank Foundation',
          awardDate: '2026-12-01',
          totalAmount: 50000,
        },
        102,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('hides Data Entry values in blindMode for Validator during PENDING_VALIDATION', async () => {
    prismaMock.loanAwardLetter.findUnique.mockResolvedValue({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.PENDING_VALIDATION,
      entries: [mockEntry1],
      logs: [],
    });

    const detail = await service.findOne(10, {
      id: 102,
      name: 'Validator',
      email: 'validator@test.dev',
      role: Role.VALIDATOR,
    });

    expect(detail.blindMode).toBe(true);
    expect(detail.entries).toEqual([]);
  });

  it('computes analytics summary, field mismatch rates, vendor totals, and operator activity', async () => {
    const adminUser = {
      id: 1,
      name: 'Super Admin',
      email: 'admin@test.dev',
      role: Role.SUPER_ADMIN,
    };

    const validatorUser = {
      id: 102,
      name: 'Validator 1',
      email: 'val@test.dev',
      role: Role.VALIDATOR,
    };

    const finalValidatorUser = {
      id: 103,
      name: 'Final Val',
      email: 'final@test.dev',
      role: Role.FINAL_VALIDATOR,
    };

    prismaMock.loanAwardLetter.findMany.mockResolvedValue([
      {
        id: 1,
        trackingCode: 'LAL-20261205-0001',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
        finalBorrowerName: 'Alice Wanjiru',
        finalVendor: 'Equity Bank Foundation',
        finalAwardDate: new Date('2026-12-01T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('50000.00'),
        finalValidator: null,
        createdAt: new Date('2026-12-01T08:00:00.000Z'),
        validatedAt: new Date('2026-12-01T10:00:00.000Z'),
        entries: [
          mockEntry1,
          {
            ...mockEntry1,
            id: 2,
            passNumber: 2,
            enteredById: 102,
            enteredBy: validatorUser,
          },
        ],
      },
      {
        id: 2,
        trackingCode: 'LAL-20261205-0002',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.THIRD_VALIDATOR_RESOLVED,
        finalBorrowerName: 'Brian Otieno',
        finalVendor: 'UoN Bursary',
        finalAwardDate: new Date('2026-12-02T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('75000.00'),
        finalValidator: finalValidatorUser,
        createdAt: new Date('2026-12-02T08:00:00.000Z'),
        validatedAt: new Date('2026-12-02T12:00:00.000Z'),
        entries: [
          {
            ...mockEntry1,
            id: 3,
            letterId: 2,
            borrowerFullName: 'Brian Otieno',
            vendor: 'UoN Bursary',
            totalAmount: new Prisma.Decimal('75000.00'),
          },
          {
            ...mockEntry1,
            id: 4,
            letterId: 2,
            passNumber: 2,
            enteredById: 102,
            enteredBy: validatorUser,
            borrowerFullName: 'Brian Otieno',
            vendor: 'UoN Bursary',
            totalAmount: new Prisma.Decimal('7500.00'),
          },
        ],
      },
      {
        id: 3,
        trackingCode: 'LAL-20261205-0003',
        status: LetterStatus.PENDING_DATA_ENTRY,
        validationMode: null,
        finalValidator: null,
        createdAt: new Date('2026-12-03T08:00:00.000Z'),
        validatedAt: null,
        entries: [],
      },
    ]);

    const analytics = await service.getAnalytics({}, adminUser);

    expect(analytics.summary).toEqual(
      expect.objectContaining({
        totalLetters: 3,
        pendingDataEntry: 1,
        validated: 2,
        dualPassCompleted: 2,
        autoMatchedCount: 1,
        escalatedCount: 1,
        autoMatchRatePct: 50,
        thirdValidatorResolvedCount: 1,
        totalValidatedAmount: '125000.00',
        avgTurnaroundHours: 3,
      }),
    );

    const totalAmountField = analytics.fieldMismatchBreakdown.find(
      (f) => f.field === 'totalAmount',
    );
    expect(totalAmountField).toEqual({
      field: 'totalAmount',
      label: 'Total Amount',
      comparisons: 2,
      mismatches: 1,
      mismatchRatePct: 50,
    });

    expect(analytics.vendorTotals).toEqual([
      { vendor: 'UoN Bursary', validatedCount: 1, totalAmount: '75000.00' },
      {
        vendor: 'Equity Bank Foundation',
        validatedCount: 1,
        totalAmount: '50000.00',
      },
    ]);

    expect(analytics.operatorActivity).toHaveLength(3);
  });

  it('exports RFC-4180 CSV with formula-injection protection and defaults to VALIDATED', async () => {
    const adminUser = {
      id: 1,
      name: 'Super Admin',
      email: 'admin@test.dev',
      role: Role.SUPER_ADMIN,
    };

    prismaMock.loanAwardLetter.findMany.mockResolvedValue([
      {
        id: 1,
        trackingCode: 'LAL-20261205-0001',
        title: 'Award, Batch "A"',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
        finalBorrowerName: '=CMD("calc")',
        finalVendor: 'Equity Bank',
        finalAwardDate: new Date('2026-12-01T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('50000.00'),
        finalValidator: null,
        finalValidatorNotes: null,
        validatedAt: new Date('2026-12-01T10:00:00.000Z'),
        createdAt: new Date('2026-12-01T08:00:00.000Z'),
        entries: [mockEntry1],
      },
    ]);

    const result = await service.exportLettersCsv({}, adminUser);

    expect(prismaMock.loanAwardLetter.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: LetterStatus.VALIDATED }),
      }),
    );
    expect(result.fileName).toMatch(/^loan-awards-validated-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(result.rowCount).toBe(1);
    expect(result.csv).toContain('"Award, Batch ""A"""');
    expect(result.csv).toContain('"\'=CMD(""calc"")"');
  });

  it('rejects invalid status filter on CSV export', async () => {
    await expect(
      service.exportLettersCsv(
        { status: 'NOT_A_STATUS' },
        {
          id: 1,
          name: 'Admin',
          email: 'admin@test.dev',
          role: Role.SUPER_ADMIN,
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns overall queue counts for SUPER_ADMIN and filters by separation of duties for VALIDATOR', async () => {
    prismaMock.loanAwardLetter.groupBy.mockResolvedValue([
      { status: LetterStatus.PENDING_DATA_ENTRY, _count: { _all: 3 } },
      { status: LetterStatus.PENDING_VALIDATION, _count: { _all: 4 } },
      { status: LetterStatus.PENDING_FINAL_VALIDATION, _count: { _all: 2 } },
      { status: LetterStatus.VALIDATED, _count: { _all: 5 } },
    ]);

    const adminCounts = await service.getQueueCounts({
      id: 1,
      name: 'Admin',
      email: 'admin@test.dev',
      role: Role.SUPER_ADMIN,
    });

    expect(adminCounts).toEqual({
      pendingDataEntry: 3,
      pendingValidation: 4,
      pendingFinalValidation: 2,
      validated: 5,
      rejected: 0,
      total: 14,
    });

    prismaMock.loanAwardLetter.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);

    const validatorCounts = await service.getQueueCounts({
      id: 102,
      name: 'Validator',
      email: 'validator@test.dev',
      role: Role.VALIDATOR,
    });

    expect(validatorCounts).toEqual({
      pendingDataEntry: 3,
      pendingValidation: 2,
      pendingFinalValidation: 1,
      validated: 5,
      rejected: 0,
      total: 14,
    });
  });

  it('prevents Pass 1 clerk from acting as 3rd final validator and supports APPROVE / REJECT outcomes', async () => {
    const entries = [
      mockEntry1,
      { ...mockEntry1, id: 2, passNumber: 2, enteredById: 102 },
    ];

    prismaMock.loanAwardLetter.findUnique.mockResolvedValueOnce({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.PENDING_FINAL_VALIDATION,
      entries,
    });

    await expect(
      service.submitFinalValidation(
        10,
        {
          decision: 'APPROVE',
          borrowerFullName: 'Alice Wanjiru',
          vendor: 'Equity Bank Foundation',
          awardDate: '2026-12-01',
          totalAmount: 50000,
        },
        101,
      ),
    ).rejects.toThrow(ForbiddenException);

    prismaMock.loanAwardLetter.findUnique.mockResolvedValueOnce({
      id: 10,
      trackingCode: 'LAL-20261205-TEST01',
      status: LetterStatus.PENDING_FINAL_VALIDATION,
      entries,
    });

    await expect(
      service.submitFinalValidation(
        10,
        { decision: 'REJECT', comment: '   ' },
        103,
      ),
    ).rejects.toThrow(BadRequestException);

    prismaMock.loanAwardLetter.findUnique
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.PENDING_FINAL_VALIDATION,
        entries,
      })
      .mockResolvedValueOnce({
        id: 10,
        trackingCode: 'LAL-20261205-TEST01',
        status: LetterStatus.REJECTED,
        finalValidatorId: 103,
        finalValidatorNotes: 'Blurry scan',
        entries,
        logs: [],
      });

    const rejected = await service.submitFinalValidation(
      10,
      { decision: 'REJECT', comment: 'Blurry scan' },
      103,
    );
    expect(rejected.status).toBe(LetterStatus.REJECTED);
    expect(rejected.finalValidatorNotes).toBe('Blurry scan');

    prismaMock.loanAwardLetter.findUnique
      .mockResolvedValueOnce({
        id: 11,
        trackingCode: 'LAL-20261205-TEST02',
        status: LetterStatus.PENDING_FINAL_VALIDATION,
        entries,
      })
      .mockResolvedValueOnce({
        id: 11,
        trackingCode: 'LAL-20261205-TEST02',
        status: LetterStatus.VALIDATED,
        validationMode: ValidationMode.THIRD_VALIDATOR_RESOLVED,
        finalBorrowerName: 'Alice Wanjiru',
        finalVendor: 'Equity Bank Foundation',
        finalAwardDate: new Date('2026-12-01T00:00:00.000Z'),
        finalTotalAmount: new Prisma.Decimal('50000.00'),
        entries,
        logs: [],
      });

    const approved = await service.submitFinalValidation(
      11,
      {
        decision: 'APPROVE',
        borrowerFullName: 'Alice Wanjiru',
        vendor: 'Equity Bank Foundation',
        awardDate: '2026-12-01',
        totalAmount: 50000,
        comment: 'Verified original scan',
      },
      103,
    );
    expect(approved.status).toBe(LetterStatus.VALIDATED);
    expect(approved.validationMode).toBe(ValidationMode.THIRD_VALIDATOR_RESOLVED);
  });

  it('filters pendingFinalValidation by separation of duties for FINAL_VALIDATOR and rejects invalid date filters', async () => {
    prismaMock.loanAwardLetter.groupBy.mockResolvedValue([
      { status: LetterStatus.PENDING_FINAL_VALIDATION, _count: { _all: 4 } },
    ]);
    prismaMock.loanAwardLetter.count.mockResolvedValueOnce(3);

    const counts = await service.getQueueCounts({
      id: 103,
      name: 'Final Val',
      email: 'final@test.dev',
      role: Role.FINAL_VALIDATOR,
    });

    expect(counts.pendingFinalValidation).toBe(3);

    await expect(
      service.exportLettersCsv(
        { status: 'ALL', dateFrom: 'not-a-date' },
        {
          id: 1,
          name: 'Admin',
          email: 'admin@test.dev',
          role: Role.SUPER_ADMIN,
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
