import { IsIn, IsNumber, IsPositive, IsUUID, Max } from 'class-validator';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
} from '../../common/enums.js';
import { IsDay, IsText } from '../../common/validators.js';

export class CreateExpenseDto {
  @IsUUID()
  projectId: string;

  @IsText(200)
  title: string;

  @IsIn(EXPENSE_CATEGORIES)
  category: ExpenseCategory;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999_999_999_999)
  amount: number;

  @IsDay()
  date: string;
}
