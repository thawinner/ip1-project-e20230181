import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Category } from './category.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

// Kept in memory for now: the list is empty again after each restart (Part 3 moves it to PostgreSQL)
@Injectable()
export class CategoriesService {
  private categories: Category[] = [];
  private nextId = 1;

  findAll(): Category[] {
    return [...this.categories].sort((a, b) => a.name.localeCompare(b.name));
  }

  findOne(id: number): Category {
    const category = this.categories.find((c) => c.id === id);
    if (!category) throw new NotFoundException('Not found');
    return category;
  }

  create(dto: CreateCategoryDto): Category {
    this.checkNameFree(dto.name);
    const now = new Date();
    const category: Category = {
      id: this.nextId++,
      name: dto.name,
      description: dto.description ?? '',
      createdAt: now,
      updatedAt: now,
    };
    this.categories.push(category);
    return category;
  }

  update(id: number, dto: UpdateCategoryDto): Category {
    const category = this.findOne(id);
    if (dto.name !== undefined) {
      this.checkNameFree(dto.name, id);
      category.name = dto.name;
    }
    if (dto.description !== undefined)
      category.description = dto.description ?? '';
    category.updatedAt = new Date();
    return category;
  }

  // "Move or delete its products first" (409) comes with the products in Part 4
  remove(id: number): void {
    this.findOne(id);
    this.categories = this.categories.filter((c) => c.id !== id);
  }

  // Names are unique ignoring case: "drinks" clashes with "Drinks"
  private checkNameFree(name: string, exceptId?: number) {
    const taken = this.categories.some(
      (c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken) {
      throw new ConflictException({
        message: 'This name is already used',
        fields: { name: 'This name is already used' },
      });
    }
  }
}
