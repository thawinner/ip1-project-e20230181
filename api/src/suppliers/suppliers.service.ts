import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Supplier } from '../generated/prisma/client.js';
import { isPrismaError } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateSupplierDto } from './dto/create-supplier.dto.js';
import type { UpdateSupplierDto } from './dto/update-supplier.dto.js';

const nameUsed = () =>
  new ConflictException({
    message: 'This name is already used',
    fields: { name: 'This name is already used' },
  });

// Optional text sent as null is saved as "", like when it is left out
const text = (value: string | null | undefined) =>
  value === null ? '' : value;

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<Supplier[]> {
    return this.prisma.supplier.findMany({ orderBy: { name: 'asc' } });
  }

  async findOne(id: number): Promise<Supplier> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw new NotFoundException('Not found');
    return supplier;
  }

  async create(dto: CreateSupplierDto): Promise<Supplier> {
    try {
      return await this.prisma.supplier.create({
        data: {
          name: dto.name,
          phone: dto.phone ?? '',
          email: dto.email ?? '',
          address: dto.address ?? '',
        },
      });
    } catch (e) {
      if (isPrismaError(e, 'P2002')) throw nameUsed();
      throw e;
    }
  }

  async update(id: number, dto: UpdateSupplierDto): Promise<Supplier> {
    try {
      return await this.prisma.supplier.update({
        where: { id },
        data: {
          name: dto.name,
          phone: text(dto.phone),
          email: text(dto.email),
          address: text(dto.address),
        },
      });
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      if (isPrismaError(e, 'P2002')) throw nameUsed();
      throw e;
    }
  }

  // Refused by the database while products, deliveries or write-offs point to it
  async remove(id: number): Promise<void> {
    try {
      await this.prisma.supplier.delete({ where: { id } });
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException('Move or delete its products first');
      }
      throw e;
    }
  }
}
