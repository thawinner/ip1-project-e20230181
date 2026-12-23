import { ValidationPipe } from '@nestjs/common';
import { toBadRequest } from './validation-errors.js';

export const createValidationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: toBadRequest,
  });
