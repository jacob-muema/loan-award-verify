import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class SubmitEntryDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Borrower full name is required' })
  @MaxLength(200)
  borrowerFullName: string;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Vendor is required' })
  @MaxLength(200)
  vendor: string;

  @IsDateString({}, { message: 'Award date must be a valid YYYY-MM-DD date' })
  awardDate: string;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Total amount must be a valid number with up to 2 decimal places' },
  )
  @IsPositive({ message: 'Total amount must be greater than 0' })
  totalAmount: number;
}
