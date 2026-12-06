import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LetterStatus, Prisma, Role, ValidationMode } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { FinalValidationDto } from './dto/final-validation.dto';
import { SubmitEntryDto } from './dto/submit-entry.dto';
import { UploadLetterDto } from './dto/upload-letter.dto';
import {
  CapturedFieldKey,
  compareLetterEntries,
  LetterComparisonResult,
} from './validation-comparator';

const ANALYTICS_FIELDS: Array<{ field: CapturedFieldKey; label: string }> = [
  { field: 'borrowerFullName', label: 'Borrower Full Name' },
  { field: 'vendor', label: 'Vendor' },
  { field: 'awardDate', label: 'Award Date' },
  { field: 'totalAmount', label: 'Total Amount' },
];

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface UploadedDocumentMeta {
  filename: string;
  originalname: string;
  mimetype: string;
}

const LETTER_INCLUDE = {
  uploadedBy: {
    select: { id: true, name: true, email: true, role: true },
  },
  finalValidator: {
    select: { id: true, name: true, email: true, role: true },
  },
  entries: {
    include: {
      enteredBy: {
        select: { id: true, name: true, email: true, role: true },
      },
    },
    orderBy: { passNumber: 'asc' as const },
  },
  logs: {
    include: {
      actor: { select: { id: true, name: true, role: true } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

@Injectable()
export class LettersService {
  constructor(private readonly prisma: PrismaService) {}

  private toUtcDate(dateStr: string): Date {
    return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
  }

  private generateTrackingCode(): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `LAL-${datePart}-${suffix}`;
  }

  private serializeEntry(entry: {
    id: number;
    passNumber: number;
    enteredById: number;
    borrowerFullName: string;
    vendor: string;
    awardDate: Date;
    totalAmount: Prisma.Decimal | number | string;
    createdAt: Date;
    enteredBy?: { id: number; name: string; email: string; role: Role };
  }) {
    return {
      id: entry.id,
      passNumber: entry.passNumber,
      enteredById: entry.enteredById,
      enteredBy: entry.enteredBy ?? null,
      borrowerFullName: entry.borrowerFullName,
      vendor: entry.vendor,
      awardDate: entry.awardDate.toISOString().slice(0, 10),
      totalAmount: Number(entry.totalAmount).toFixed(2),
      createdAt: entry.createdAt,
    };
  }

  private formatLetterDetail(
    letter: any,
    currentUser: AuthUser,
  ): Record<string, unknown> {
    const entry1 = letter.entries?.find((e: any) => e.passNumber === 1);
    const entry2 = letter.entries?.find((e: any) => e.passNumber === 2);

    // Blind validation: Validator must not see Data Entry Clerk's values while PENDING_VALIDATION.
    const isBlindForCurrentUser =
      currentUser.role === Role.VALIDATOR &&
      letter.status === LetterStatus.PENDING_VALIDATION;

    let comparison: LetterComparisonResult | null = null;
    if (entry1 && entry2) {
      comparison = compareLetterEntries(entry1, entry2);
    }

    return {
      id: letter.id,
      trackingCode: letter.trackingCode,
      title: letter.title,
      status: letter.status,
      validationMode: letter.validationMode,
      uploadedBy: letter.uploadedBy ?? null,
      hasDocument: Boolean(letter.documentPath),
      documentName: letter.documentName,
      documentMimeType: letter.documentMimeType,
      finalBorrowerName: letter.finalBorrowerName,
      finalVendor: letter.finalVendor,
      finalAwardDate: letter.finalAwardDate
        ? letter.finalAwardDate.toISOString().slice(0, 10)
        : null,
      finalTotalAmount:
        letter.finalTotalAmount !== null && letter.finalTotalAmount !== undefined
          ? Number(letter.finalTotalAmount).toFixed(2)
          : null,
      finalValidator: letter.finalValidator ?? null,
      finalValidatorNotes: letter.finalValidatorNotes,
      validatedAt: letter.validatedAt,
      createdAt: letter.createdAt,
      updatedAt: letter.updatedAt,
      dataEntryById: entry1?.enteredById ?? null,
      dataEntryByName: entry1?.enteredBy?.name ?? null,
      validatedPass2ById: entry2?.enteredById ?? null,
      validatedPass2ByName: entry2?.enteredBy?.name ?? null,
      blindMode: isBlindForCurrentUser,
      entries: isBlindForCurrentUser
        ? []
        : (letter.entries ?? []).map((e: any) => this.serializeEntry(e)),
      comparison,
      logs: letter.logs ?? [],
    };
  }

  /**
   * Step 0: Admin uploads a scanned Loan Award Letter for data entry.
   */
  async uploadLetter(
    dto: UploadLetterDto,
    adminId: number,
    file?: UploadedDocumentMeta,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Please attach a scanned Loan Award Letter image or PDF',
      );
    }

    const trackingCode = this.generateTrackingCode();

    const created = await this.prisma.$transaction(async (tx) => {
      const letter = await tx.loanAwardLetter.create({
        data: {
          trackingCode,
          title: dto.title?.trim() || file.originalname,
          status: LetterStatus.PENDING_DATA_ENTRY,
          uploadedById: adminId,
          documentPath: file.filename,
          documentName: file.originalname,
          documentMimeType: file.mimetype,
        },
      });

      await tx.validationLog.create({
        data: {
          letterId: letter.id,
          actorId: adminId,
          action: 'DOCUMENT_UPLOADED',
          details: {
            trackingCode,
            fileName: file.originalname,
          },
        },
      });

      return tx.loanAwardLetter.findUnique({
        where: { id: letter.id },
        include: LETTER_INCLUDE,
      });
    });

    return this.formatLetterDetail(created, {
      id: adminId,
      name: '',
      email: '',
      role: Role.SUPER_ADMIN,
    });
  }

  /**
   * Step 1: Data Entry Clerk keys in Borrower Full Name, Vendor, Award Date, and Total from the uploaded scan.
   */
  async submitDataEntry(letterId: number, dto: SubmitEntryDto, clerkId: number) {
    const letter = await this.prisma.loanAwardLetter.findUnique({
      where: { id: letterId },
      include: { entries: true },
    });

    if (!letter) {
      throw new NotFoundException(`Loan award letter #${letterId} not found`);
    }

    if (letter.status !== LetterStatus.PENDING_DATA_ENTRY) {
      throw new ConflictException(
        `Letter ${letter.trackingCode} is already in status ${letter.status}`,
      );
    }

    const awardDate = this.toUtcDate(dto.awardDate);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.letterEntry.create({
        data: {
          letterId,
          passNumber: 1,
          enteredById: clerkId,
          borrowerFullName: dto.borrowerFullName.trim(),
          vendor: dto.vendor.trim(),
          awardDate,
          totalAmount: new Prisma.Decimal(Number(dto.totalAmount).toFixed(2)),
        },
      });

      await tx.loanAwardLetter.update({
        where: { id: letterId },
        data: { status: LetterStatus.PENDING_VALIDATION },
      });

      await tx.validationLog.create({
        data: {
          letterId,
          actorId: clerkId,
          action: 'DATA_ENTRY_SUBMITTED',
          details: { trackingCode: letter.trackingCode },
        },
      });

      return tx.loanAwardLetter.findUnique({
        where: { id: letterId },
        include: LETTER_INCLUDE,
      });
    });

    return this.formatLetterDetail(updated, {
      id: clerkId,
      name: '',
      email: '',
      role: Role.DATA_ENTRY_CLERK,
    });
  }

  /**
   * Step 2: Validator independently types what is in the image and matches against Data Entry.
   * Exact case-insensitive match on all 4 fields -> VALIDATED (no 3rd validator).
   * Any mismatch -> PENDING_FINAL_VALIDATION (routed to 3rd & Final Validator).
   */
  async submitValidation(
    letterId: number,
    dto: SubmitEntryDto,
    validatorId: number,
  ) {
    const letter = await this.prisma.loanAwardLetter.findUnique({
      where: { id: letterId },
      include: { entries: { orderBy: { passNumber: 'asc' } } },
    });

    if (!letter) {
      throw new NotFoundException(`Loan award letter #${letterId} not found`);
    }

    if (letter.status !== LetterStatus.PENDING_VALIDATION) {
      throw new ConflictException(
        `Letter ${letter.trackingCode} is in status ${letter.status} and cannot accept Step 2 validation`,
      );
    }

    const entry1 = letter.entries.find((e) => e.passNumber === 1);
    if (!entry1) {
      throw new ConflictException('Data entry submission is missing for this letter');
    }

    if (entry1.enteredById === validatorId) {
      throw new ForbiddenException(
        'Separation of duties violation: the same user cannot perform both data entry and validation',
      );
    }

    const awardDate = this.toUtcDate(dto.awardDate);
    const comparison = compareLetterEntries(entry1, dto);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.letterEntry.create({
        data: {
          letterId,
          passNumber: 2,
          enteredById: validatorId,
          borrowerFullName: dto.borrowerFullName.trim(),
          vendor: dto.vendor.trim(),
          awardDate,
          totalAmount: new Prisma.Decimal(Number(dto.totalAmount).toFixed(2)),
        },
      });

      if (comparison.allMatched) {
        await tx.loanAwardLetter.update({
          where: { id: letterId },
          data: {
            status: LetterStatus.VALIDATED,
            validationMode: ValidationMode.DUAL_ENTRY_AUTO_MATCH,
            finalBorrowerName: entry1.borrowerFullName,
            finalVendor: entry1.vendor,
            finalAwardDate: entry1.awardDate,
            finalTotalAmount: entry1.totalAmount,
            validatedAt: new Date(),
          },
        });

        await tx.validationLog.create({
          data: {
            letterId,
            actorId: validatorId,
            action: 'VALIDATION_MATCHED',
            details: comparison as unknown as Prisma.InputJsonValue,
          },
        });
      } else {
        await tx.loanAwardLetter.update({
          where: { id: letterId },
          data: {
            status: LetterStatus.PENDING_FINAL_VALIDATION,
          },
        });

        await tx.validationLog.create({
          data: {
            letterId,
            actorId: validatorId,
            action: 'MISMATCH_ROUTED_TO_FINAL',
            details: comparison as unknown as Prisma.InputJsonValue,
          },
        });
      }

      return tx.loanAwardLetter.findUnique({
        where: { id: letterId },
        include: LETTER_INCLUDE,
      });
    });

    return {
      letter: this.formatLetterDetail(updated, {
        id: validatorId,
        name: '',
        email: '',
        role: Role.VALIDATOR,
      }),
      comparison,
    };
  }

  /**
   * Step 3: 3rd & Final Validator resolves mismatches when Step 2 had any Red X (✗) fields.
   */
  async submitFinalValidation(
    letterId: number,
    dto: FinalValidationDto,
    finalValidatorId: number,
  ) {
    const letter = await this.prisma.loanAwardLetter.findUnique({
      where: { id: letterId },
      include: { entries: { orderBy: { passNumber: 'asc' } } },
    });

    if (!letter) {
      throw new NotFoundException(`Loan award letter #${letterId} not found`);
    }

    if (letter.status !== LetterStatus.PENDING_FINAL_VALIDATION) {
      throw new ConflictException(
        `Letter ${letter.trackingCode} is not awaiting 3rd final validation (status: ${letter.status})`,
      );
    }

    const entry1 = letter.entries.find((e) => e.passNumber === 1);
    const entry2 = letter.entries.find((e) => e.passNumber === 2);

    if (
      entry1?.enteredById === finalValidatorId ||
      entry2?.enteredById === finalValidatorId
    ) {
      throw new ForbiddenException(
        'Separation of duties violation: the 3rd validator must be distinct from the Data Entry Clerk and Step 2 Validator',
      );
    }

    if (dto.decision === 'REJECT' && !dto.comment?.trim()) {
      throw new BadRequestException('Rejection reason is required');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.decision === 'REJECT') {
        await tx.loanAwardLetter.update({
          where: { id: letterId },
          data: {
            status: LetterStatus.REJECTED,
            finalValidatorId,
            finalValidatorNotes: dto.comment!.trim(),
            validatedAt: new Date(),
          },
        });

        await tx.validationLog.create({
          data: {
            letterId,
            actorId: finalValidatorId,
            action: 'FINAL_REJECTED',
            details: { reason: dto.comment!.trim() },
          },
        });
      } else {
        if (
          !dto.borrowerFullName ||
          !dto.vendor ||
          !dto.awardDate ||
          dto.totalAmount === undefined
        ) {
          throw new BadRequestException(
            'All 4 final fields are required when approving',
          );
        }

        const awardDate = this.toUtcDate(dto.awardDate);
        const totalDecimal = new Prisma.Decimal(
          Number(dto.totalAmount).toFixed(2),
        );

        await tx.loanAwardLetter.update({
          where: { id: letterId },
          data: {
            status: LetterStatus.VALIDATED,
            validationMode: ValidationMode.THIRD_VALIDATOR_RESOLVED,
            finalBorrowerName: dto.borrowerFullName.trim(),
            finalVendor: dto.vendor.trim(),
            finalAwardDate: awardDate,
            finalTotalAmount: totalDecimal,
            finalValidatorId,
            finalValidatorNotes: dto.comment?.trim() || null,
            validatedAt: new Date(),
          },
        });

        await tx.validationLog.create({
          data: {
            letterId,
            actorId: finalValidatorId,
            action: 'FINAL_VALIDATED',
            details: {
              finalBorrowerName: dto.borrowerFullName.trim(),
              finalVendor: dto.vendor.trim(),
              finalAwardDate: dto.awardDate.slice(0, 10),
              finalTotalAmount: Number(dto.totalAmount).toFixed(2),
              comment: dto.comment?.trim() || null,
            },
          },
        });
      }

      return tx.loanAwardLetter.findUnique({
        where: { id: letterId },
        include: LETTER_INCLUDE,
      });
    });

    return this.formatLetterDetail(updated, {
      id: finalValidatorId,
      name: '',
      email: '',
      role: Role.FINAL_VALIDATOR,
    });
  }

  private async getGroupedStatusCounts() {
    const groupedCounts = await this.prisma.loanAwardLetter.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    const counts = {
      pendingDataEntry: 0,
      pendingValidation: 0,
      pendingFinalValidation: 0,
      validated: 0,
      rejected: 0,
      total: 0,
    };

    for (const row of groupedCounts) {
      const count = row._count._all;
      counts.total += count;
      if (row.status === LetterStatus.PENDING_DATA_ENTRY) {
        counts.pendingDataEntry = count;
      }
      if (row.status === LetterStatus.PENDING_VALIDATION) {
        counts.pendingValidation = count;
      }
      if (row.status === LetterStatus.PENDING_FINAL_VALIDATION) {
        counts.pendingFinalValidation = count;
      }
      if (row.status === LetterStatus.VALIDATED) counts.validated = count;
      if (row.status === LetterStatus.REJECTED) counts.rejected = count;
    }

    return counts;
  }

  async getQueueCounts(currentUser: AuthUser) {
    const counts = await this.getGroupedStatusCounts();

    if (currentUser.role === Role.VALIDATOR) {
      const [actionableValidation, actionableFinalValidation] = await Promise.all([
        this.prisma.loanAwardLetter.count({
          where: {
            status: LetterStatus.PENDING_VALIDATION,
            entries: { none: { enteredById: currentUser.id } },
          },
        }),
        this.prisma.loanAwardLetter.count({
          where: {
            status: LetterStatus.PENDING_FINAL_VALIDATION,
            entries: { none: { enteredById: currentUser.id } },
          },
        }),
      ]);
      counts.pendingValidation = actionableValidation;
      counts.pendingFinalValidation = actionableFinalValidation;
    } else if (currentUser.role === Role.FINAL_VALIDATOR) {
      counts.pendingFinalValidation = await this.prisma.loanAwardLetter.count({
        where: {
          status: LetterStatus.PENDING_FINAL_VALIDATION,
          entries: { none: { enteredById: currentUser.id } },
        },
      });
    }

    return counts;
  }

  private parseFilterDate(dateStr: string, endOfDay: boolean): Date {
    const isoDay = dateStr.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) {
      throw new BadRequestException(`Invalid date filter: ${dateStr}`);
    }
    const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    const parsed = new Date(`${isoDay}${suffix}`);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`Invalid date filter: ${dateStr}`);
    }
    return parsed;
  }

  private buildLetterWhere(
    query: {
      status?: LetterStatus;
      search?: string;
      vendor?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    currentUser: AuthUser,
  ): Prisma.LoanAwardLetterWhereInput {
    const where: Prisma.LoanAwardLetterWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { trackingCode: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { finalBorrowerName: { contains: search, mode: 'insensitive' } },
        { finalVendor: { contains: search, mode: 'insensitive' } },
      ];
    }

    const vendor = query.vendor?.trim();
    if (vendor && currentUser.role !== Role.VALIDATOR) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { finalVendor: { contains: vendor, mode: 'insensitive' } },
            {
              entries: {
                some: {
                  vendor: { contains: vendor, mode: 'insensitive' },
                },
              },
            },
          ],
        },
      ];
    }

    if (query.dateFrom || query.dateTo) {
      const createdAtFilter: Prisma.DateTimeFilter = {};
      if (query.dateFrom) {
        createdAtFilter.gte = this.parseFilterDate(query.dateFrom, false);
      }
      if (query.dateTo) {
        createdAtFilter.lte = this.parseFilterDate(query.dateTo, true);
      }
      where.createdAt = createdAtFilter;
    }

    return where;
  }

  async findAll(
    query: {
      status?: LetterStatus;
      search?: string;
      vendor?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    currentUser: AuthUser,
  ) {
    const where = this.buildLetterWhere(query, currentUser);

    const [letters, counts] = await Promise.all([
      this.prisma.loanAwardLetter.findMany({
        where,
        include: {
          uploadedBy: {
            select: { id: true, name: true, email: true, role: true },
          },
          finalValidator: {
            select: { id: true, name: true, email: true, role: true },
          },
          entries: {
            include: {
              enteredBy: {
                select: { id: true, name: true, email: true, role: true },
              },
            },
            orderBy: { passNumber: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.getGroupedStatusCounts(),
    ]);

    return {
      counts,
      items: letters.map((letter) =>
        this.formatLetterDetail(letter, currentUser),
      ),
    };
  }

  /**
   * Computes operational, field-mismatch, vendor disbursement, and staff activity analytics.
   */
  async getAnalytics(
    query: {
      vendor?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    currentUser: AuthUser,
  ) {
    const where = this.buildLetterWhere(
      {
        vendor: query.vendor,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
      },
      currentUser,
    );

    const letters = await this.prisma.loanAwardLetter.findMany({
      where,
      include: {
        finalValidator: {
          select: { id: true, name: true, email: true, role: true },
        },
        entries: {
          include: {
            enteredBy: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
          orderBy: { passNumber: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const summary = {
      totalLetters: letters.length,
      pendingDataEntry: 0,
      pendingValidation: 0,
      pendingFinalValidation: 0,
      validated: 0,
      rejected: 0,
      dualPassCompleted: 0,
      autoMatchedCount: 0,
      escalatedCount: 0,
      autoMatchRatePct: 0,
      thirdValidatorResolvedCount: 0,
      totalValidatedAmount: '0.00',
      avgTurnaroundHours: null as number | null,
    };

    const fieldStats = new Map<
      CapturedFieldKey,
      { label: string; comparisons: number; mismatches: number }
    >(
      ANALYTICS_FIELDS.map(({ field, label }) => [
        field,
        { label, comparisons: 0, mismatches: 0 },
      ]),
    );

    const vendorMap = new Map<
      string,
      { vendor: string; validatedCount: number; totalAmount: number }
    >();

    const operatorMap = new Map<
      number,
      {
        userId: number;
        name: string;
        role: Role;
        pass1Count: number;
        pass2Count: number;
        finalDecisionCount: number;
        totalActions: number;
      }
    >();

    const ensureOperator = (user?: {
      id: number;
      name: string;
      role: Role;
    } | null) => {
      if (!user) return null;
      let existing = operatorMap.get(user.id);
      if (!existing) {
        existing = {
          userId: user.id,
          name: user.name,
          role: user.role,
          pass1Count: 0,
          pass2Count: 0,
          finalDecisionCount: 0,
          totalActions: 0,
        };
        operatorMap.set(user.id, existing);
      }
      return existing;
    };

    let validatedAmountSum = 0;
    let turnaroundHoursSum = 0;
    let turnaroundCount = 0;

    for (const letter of letters) {
      if (letter.status === LetterStatus.PENDING_DATA_ENTRY) {
        summary.pendingDataEntry += 1;
      } else if (letter.status === LetterStatus.PENDING_VALIDATION) {
        summary.pendingValidation += 1;
      } else if (letter.status === LetterStatus.PENDING_FINAL_VALIDATION) {
        summary.pendingFinalValidation += 1;
      } else if (letter.status === LetterStatus.VALIDATED) {
        summary.validated += 1;
      } else if (letter.status === LetterStatus.REJECTED) {
        summary.rejected += 1;
      }

      if (letter.validationMode === ValidationMode.THIRD_VALIDATOR_RESOLVED) {
        summary.thirdValidatorResolvedCount += 1;
      }

      if (letter.status === LetterStatus.VALIDATED) {
        const amount = Number(letter.finalTotalAmount ?? 0);
        if (Number.isFinite(amount)) {
          validatedAmountSum += amount;
          const vendorKey = (letter.finalVendor || 'Unknown Vendor').trim();
          const normalizedKey = vendorKey.toLowerCase();
          const currentVendor = vendorMap.get(normalizedKey) ?? {
            vendor: vendorKey,
            validatedCount: 0,
            totalAmount: 0,
          };
          currentVendor.validatedCount += 1;
          currentVendor.totalAmount += amount;
          vendorMap.set(normalizedKey, currentVendor);
        }
      }

      if (letter.validatedAt && letter.createdAt) {
        const diffMs =
          new Date(letter.validatedAt).getTime() -
          new Date(letter.createdAt).getTime();
        if (diffMs >= 0) {
          turnaroundHoursSum += diffMs / (1000 * 60 * 60);
          turnaroundCount += 1;
        }
      }

      const entry1 = letter.entries?.find((e) => e.passNumber === 1);
      const entry2 = letter.entries?.find((e) => e.passNumber === 2);

      const op1 = ensureOperator(entry1?.enteredBy);
      if (op1) {
        op1.pass1Count += 1;
        op1.totalActions += 1;
      }

      const op2 = ensureOperator(entry2?.enteredBy);
      if (op2) {
        op2.pass2Count += 1;
        op2.totalActions += 1;
      }

      if (
        letter.finalValidator &&
        letter.validationMode === ValidationMode.THIRD_VALIDATOR_RESOLVED
      ) {
        const op3 = ensureOperator(letter.finalValidator);
        if (op3) {
          op3.finalDecisionCount += 1;
          op3.totalActions += 1;
        }
      } else if (
        letter.finalValidator &&
        letter.status === LetterStatus.REJECTED
      ) {
        const op3 = ensureOperator(letter.finalValidator);
        if (op3) {
          op3.finalDecisionCount += 1;
          op3.totalActions += 1;
        }
      }

      if (entry1 && entry2) {
        summary.dualPassCompleted += 1;
        const comparison = compareLetterEntries(entry1, entry2);
        if (comparison.allMatched) {
          summary.autoMatchedCount += 1;
        } else {
          summary.escalatedCount += 1;
        }

        for (const { field } of ANALYTICS_FIELDS) {
          const stat = fieldStats.get(field)!;
          stat.comparisons += 1;
          if (!comparison.fieldResults[field].matched) {
            stat.mismatches += 1;
          }
        }
      }
    }

    summary.totalValidatedAmount = validatedAmountSum.toFixed(2);
    summary.autoMatchRatePct =
      summary.dualPassCompleted > 0
        ? Number(
            (
              (summary.autoMatchedCount / summary.dualPassCompleted) *
              100
            ).toFixed(1),
          )
        : 0;
    summary.avgTurnaroundHours =
      turnaroundCount > 0
        ? Number((turnaroundHoursSum / turnaroundCount).toFixed(1))
        : null;

    const fieldMismatchBreakdown = ANALYTICS_FIELDS.map(({ field }) => {
      const stat = fieldStats.get(field)!;
      return {
        field,
        label: stat.label,
        comparisons: stat.comparisons,
        mismatches: stat.mismatches,
        mismatchRatePct:
          stat.comparisons > 0
            ? Number(((stat.mismatches / stat.comparisons) * 100).toFixed(1))
            : 0,
      };
    });

    const vendorTotals = Array.from(vendorMap.values())
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .map((item) => ({
        vendor: item.vendor,
        validatedCount: item.validatedCount,
        totalAmount: item.totalAmount.toFixed(2),
      }));

    const operatorActivity = Array.from(operatorMap.values()).sort(
      (a, b) => b.totalActions - a.totalActions,
    );

    return {
      filters: {
        vendor: query.vendor?.trim() || null,
        dateFrom: query.dateFrom?.trim().slice(0, 10) || null,
        dateTo: query.dateTo?.trim().slice(0, 10) || null,
      },
      summary,
      fieldMismatchBreakdown,
      vendorTotals,
      operatorActivity,
    };
  }

  /**
   * Exports loan award records as an RFC-4180 CSV with spreadsheet formula-injection protection.
   * Defaults to VALIDATED records unless status=ALL or a specific LetterStatus is provided.
   */
  async exportLettersCsv(
    query: {
      status?: string;
      search?: string;
      vendor?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    currentUser: AuthUser,
  ) {
    let resolvedStatus: LetterStatus | undefined = LetterStatus.VALIDATED;
    const rawStatus = query.status?.trim();
    if (rawStatus) {
      if (rawStatus.toUpperCase() === 'ALL') {
        resolvedStatus = undefined;
      } else if (
        Object.values(LetterStatus).includes(rawStatus as LetterStatus)
      ) {
        resolvedStatus = rawStatus as LetterStatus;
      } else {
        throw new BadRequestException(`Invalid status filter: ${rawStatus}`);
      }
    }

    const where = this.buildLetterWhere(
      {
        status: resolvedStatus,
        search: query.search,
        vendor: query.vendor,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
      },
      currentUser,
    );

    const letters = await this.prisma.loanAwardLetter.findMany({
      where,
      include: {
        finalValidator: {
          select: { id: true, name: true, email: true, role: true },
        },
        entries: {
          include: {
            enteredBy: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
          orderBy: { passNumber: 'asc' },
        },
      },
      orderBy: [{ validatedAt: 'desc' }, { createdAt: 'desc' }],
    });

    const headers = [
      'Tracking Code',
      'Title',
      'Status',
      'Validation Mode',
      'Final Borrower Name',
      'Final Vendor',
      'Final Award Date',
      'Final Total Amount',
      'Data Entry Clerk',
      'Step 2 Validator',
      'Final Validator',
      'Final Validator Notes',
      'Validated At',
      'Uploaded At',
    ];

    const rows = letters.map((letter) => {
      const entry1 = letter.entries?.find((e) => e.passNumber === 1);
      const entry2 = letter.entries?.find((e) => e.passNumber === 2);

      return [
        letter.trackingCode,
        letter.title ?? '',
        letter.status,
        letter.validationMode ?? '',
        letter.finalBorrowerName ?? '',
        letter.finalVendor ?? '',
        letter.finalAwardDate
          ? new Date(letter.finalAwardDate).toISOString().slice(0, 10)
          : '',
        letter.finalTotalAmount !== null &&
        letter.finalTotalAmount !== undefined
          ? Number(letter.finalTotalAmount).toFixed(2)
          : '',
        entry1?.enteredBy?.name ?? '',
        entry2?.enteredBy?.name ?? '',
        letter.finalValidator?.name ?? '',
        letter.finalValidatorNotes ?? '',
        letter.validatedAt ? new Date(letter.validatedAt).toISOString() : '',
        new Date(letter.createdAt).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const dateStamp = new Date().toISOString().slice(0, 10);
    const scopeLabel = resolvedStatus
      ? resolvedStatus.toLowerCase().replace(/_/g, '-')
      : 'all';

    return {
      csv,
      fileName: `loan-awards-${scopeLabel}-${dateStamp}.csv`,
      rowCount: letters.length,
    };
  }

  async findOne(letterId: number, currentUser: AuthUser) {
    const letter = await this.prisma.loanAwardLetter.findUnique({
      where: { id: letterId },
      include: LETTER_INCLUDE,
    });

    if (!letter) {
      throw new NotFoundException(`Loan award letter #${letterId} not found`);
    }

    return this.formatLetterDetail(letter, currentUser);
  }

  async getDocumentInfo(letterId: number) {
    const letter = await this.prisma.loanAwardLetter.findUnique({
      where: { id: letterId },
      select: {
        id: true,
        documentPath: true,
        documentName: true,
        documentMimeType: true,
      },
    });

    if (!letter || !letter.documentPath) {
      throw new NotFoundException(
        `No uploaded document attached to letter #${letterId}`,
      );
    }

    const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
    const resolvedPath = path.resolve(uploadDir, path.basename(letter.documentPath));

    if (!resolvedPath.startsWith(uploadDir) || !fs.existsSync(resolvedPath)) {
      throw new NotFoundException('Uploaded document file could not be found');
    }

    return {
      filePath: resolvedPath,
      fileName: letter.documentName || path.basename(resolvedPath),
      mimeType: letter.documentMimeType || 'application/octet-stream',
    };
  }
}
