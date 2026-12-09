import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorBody {
  message?: string | string[];
  fields?: Record<string, string>;
}

// Every error leaves the API as { statusCode, message, fields? }, the shape the web app reads
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (!(exception instanceof HttpException)) {
      this.logger.error(exception);
      const message = 'Something went wrong, please try again';
      res.status(500).json({ statusCode: 500, message });
      return;
    }

    const statusCode = exception.getStatus();
    const body = exception.getResponse();
    const { message, fields }: ErrorBody =
      typeof body === 'string' ? { message: body } : body;
    res.status(statusCode).json({
      statusCode,
      message:
        (Array.isArray(message) ? message[0] : message) ?? exception.message,
      ...(fields && { fields }),
    });
  }
}
