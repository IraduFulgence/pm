import { ArgumentsHost, Catch, ConflictException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { QueryFailedError } from 'typeorm';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** Two requests can race past a check; the database then refuses one of them. */
@Catch(QueryFailedError)
export class DatabaseErrorFilter extends BaseExceptionFilter {
  catch(error: QueryFailedError, host: ArgumentsHost) {
    const { code } = error.driverError as { code?: string };
    if (code === UNIQUE_VIOLATION) {
      return super.catch(new ConflictException('This already exists'), host);
    }
    if (code === FOREIGN_KEY_VIOLATION) {
      return super.catch(
        new ConflictException('This refers to something that no longer exists'),
        host,
      );
    }
    return super.catch(error, host);
  }
}
