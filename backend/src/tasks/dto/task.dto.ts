import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  type Priority,
  type TaskStatus,
  type TaskType,
} from '../../common/enums.js';
import { IsDay, IsText } from '../../common/validators.js';

class TaskFields {
  @IsUUID()
  projectId: string;

  @IsText(300)
  title: string;

  @IsString()
  @MaxLength(20_000)
  description: string;

  @IsIn(TASK_TYPES)
  type: TaskType;

  @IsIn(TASK_STATUSES)
  status: TaskStatus;

  @IsIn(PRIORITIES)
  priority: Priority;

  @IsOptional()
  @IsUUID()
  assigneeId: string | null;

  @IsOptional()
  @IsDay()
  startDate: string | null;

  @IsOptional()
  @IsDay()
  dueDate: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99_999)
  estimateHours: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  storyPoints: number | null;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  labels: string[];

  @IsOptional()
  @IsUUID()
  milestoneId: string | null;

  @IsOptional()
  @IsUUID()
  sprintId: string | null;

  @IsOptional()
  @IsUUID()
  phaseId: string | null;
}

export class UpdateTaskDto extends PartialType(TaskFields, {
  skipNullProperties: false,
}) {}

export class CreateTaskDto extends UpdateTaskDto {
  @IsUUID()
  declare projectId: string;

  @IsText(300)
  declare title: string;
}

export class MoveTaskDto {
  @IsIn(TASK_STATUSES)
  status: TaskStatus;

  /** The task that ends up right above, or null at the top. */
  @IsOptional()
  @IsUUID()
  prevId?: string | null;

  /** The task that ends up right below, or null at the bottom. */
  @IsOptional()
  @IsUUID()
  nextId?: string | null;
}

export class ListTasksDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsUUID()
  sprintId?: string;

  @IsOptional()
  @IsUUID()
  phaseId?: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @IsOptional()
  @IsIn(PRIORITIES)
  priority?: Priority;

  /** Text to find in the title */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class CreateSubtaskDto {
  @IsText(300)
  title: string;

  /** Someone on the project's team */
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;

  @IsOptional()
  @IsDay()
  dueDate?: string | null;
}

class SubtaskPatch {
  @IsText(300)
  title: string;

  @IsBoolean()
  done: boolean;

  @IsOptional()
  @IsUUID()
  assigneeId: string | null;

  @IsOptional()
  @IsDay()
  dueDate: string | null;
}

export class UpdateSubtaskDto extends PartialType(SubtaskPatch, {
  skipNullProperties: false,
}) {}

/** JSON, or a multipart form when files come with it (field `files`). */
export class CreateCommentDto {
  /** Optional when files come with the comment */
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  body?: string;

  /** The comment this replies to */
  @IsOptional()
  @IsUUID()
  parentId?: string;
}

export class UpdateCommentDto {
  @IsText(10_000)
  body: string;
}

export class RequestReviewDto {
  /** Someone on the project's team, or an admin; not the assignee */
  @IsUUID()
  reviewerId: string;

  /** Posted as a comment */
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  note?: string;
}

export class ReviewDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  note?: string;
}

export class RequestChangesDto {
  /** What needs to change */
  @IsText(10_000)
  note: string;
}
