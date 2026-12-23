import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { DeliveriesService } from './deliveries.service.js';
import { CreateDeliveryDto } from './dto/create-delivery.dto.js';
import { DeliveryLineDto } from './dto/delivery-line.dto.js';
import { DeliveryQueryDto } from './dto/delivery-query.dto.js';

// No PATCH or DELETE: a delivery records what arrived; a mistake is fixed with an adjustment (M3)
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get()
  findPage(@Query() query: DeliveryQueryDto) {
    return this.deliveries.findPage(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.deliveries.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateDeliveryDto) {
    return this.deliveries.create(dto);
  }

  @Post(':id/lines')
  addLine(
    @Param('id', ParseIntPipe) id: number,
    @Body() line: DeliveryLineDto,
  ) {
    return this.deliveries.addLine(id, line);
  }
}
