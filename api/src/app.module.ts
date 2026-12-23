import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CategoriesModule } from './categories/categories.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';
import { ProductsModule } from './products/products.module.js';
import { DeliveriesModule } from './deliveries/deliveries.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HttpErrorFilter } from './common/http-error.filter.js';
import { createValidationPipe } from './common/validation.pipe.js';

@Module({
  imports: [
    PrismaModule,
    CategoriesModule,
    SuppliersModule,
    ProductsModule,
    DeliveriesModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Registered here, not in main.ts, so the e2e tests get them too
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: HttpErrorFilter },
  ],
})
export class AppModule {}
