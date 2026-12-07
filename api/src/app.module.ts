import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HttpErrorFilter } from './common/http-error.filter.js';
import { toBadRequest } from './common/validation-errors.js';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [
    AppService,
    // Registered here, not in main.ts, so the e2e tests get them too
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: toBadRequest,
      }),
    },
    { provide: APP_FILTER, useClass: HttpErrorFilter },
  ],
})
export class AppModule {}
