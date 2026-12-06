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
});
