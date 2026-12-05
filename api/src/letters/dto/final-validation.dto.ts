import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class FinalValidationDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision: 'APPROVE' | 'REJECT';

  @ValidateIf((o: FinalValidationDto) => o.decision === 'APPROVE')
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Borrower full name is required when approving' })
  @MaxLength(200)
  borrowerFullName?: string;

  @ValidateIf((o: FinalValidationDto) => o.decision === 'APPROVE')
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Vendor is required when approving' })
  @MaxLength(200)
  vendor?: string;

  @ValidateIf((o: FinalValidationDto) => o.decision === 'APPROVE')
  @IsDateString({}, { message: 'Award date must be a valid YYYY-MM-DD date' })
  awardDate?: string;

  @ValidateIf((o: FinalValidationDto) => o.decision === 'APPROVE')
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  totalAmount?: number;

  @ValidateIf(
    (o: FinalValidationDto) =>
      o.decision === 'REJECT' ||
      (o.comment !== undefined && o.comment !== null),
  )
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'A rejection reason is required when rejecting' })
  @MaxLength(500)
  comment?: string;
}
