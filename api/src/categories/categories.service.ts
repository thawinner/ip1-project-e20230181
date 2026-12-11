import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Category } from '../generated/prisma/client.js';
import { isPrismaError } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

const nameUsed = () =>
  new ConflictException({
    message: 'This name is already used',
    fields: { name: 'This name is already used' },
  });

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<Category[]> {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async findOne(id: number): Promise<Category> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Not found');
    return category;
  }

  // The unique index on lower(name) decides if a name is taken, so two requests at once cannot both win
  async create(dto: CreateCategoryDto): Promise<Category> {
    try {
      return await this.prisma.category.create({
        data: { name: dto.name, description: dto.description ?? '' },
      });
    } catch (e) {
      if (isPrismaError(e, 'P2002')) throw nameUsed();
      throw e;
    }
  }

  async update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    try {
      return await this.prisma.category.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description === null ? '' : dto.description,
        },
      });
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      if (isPrismaError(e, 'P2002')) throw nameUsed();
      throw e;
    }
  }

  async remove(id: number): Promise<void> {
    try {
      await this.prisma.category.delete({ where: { id } });
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException('Move or delete its products first');
      }
      throw e;
    }
  }
}
