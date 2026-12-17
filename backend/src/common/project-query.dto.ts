import { IsOptional, IsUUID } from 'class-validator';

/** Optional filter for lists of things that belong to a project. */
export class ProjectQueryDto {
  @IsOptional()
  @IsUUID()
  projectId?: string;
}
