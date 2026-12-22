import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { isPrismaError } from '../prisma/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateProductDto } from './dto/create-product.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';

// The supplier links are read with every product, to build supplierIds and preferredSupplierId
const withSuppliers = {
  suppliers: { orderBy: { supplierId: 'asc' } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof withSuppliers }>;
type Tx = Prisma.TransactionClient;

// The shape in docs/api-contract.md: the bridge rows become two fields, the Decimal becomes a number
export function toProduct({ suppliers, costPrice, ...product }: ProductRow) {
  return {
    ...product,
    costPrice: costPrice.toNumber(),
    supplierIds: suppliers.map((s) => s.supplierId),
    preferredSupplierId:
      suppliers.find((s) => s.isPreferred)?.supplierId ?? null,
  };
}

const badField = (field: string, message: string) =>
  new BadRequestException({ message, fields: { [field]: message } });

const skuTaken = () =>
  new ConflictException({
    message: 'SKU already exists',
    fields: { sku: 'SKU already exists' },
  });

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne(id: number) {
    const row = await this.prisma.product.findUnique({
      where: { id },
      include: withSuppliers,
    });
    if (!row) throw new NotFoundException('Not found');
    return toProduct(row);
  }

  // One transaction: the category and suppliers are checked, then the product and its links are saved together
  async create(dto: CreateProductDto) {
    const { supplierIds = [], preferredSupplierId = null, ...fields } = dto;
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        await this.checkLinks(tx, fields.categoryId, supplierIds);
        return tx.product.create({
          data: {
            ...fields,
            suppliers: {
              create: supplierIds.map((supplierId) => ({
                supplierId,
                isPreferred: supplierId === preferredSupplierId,
              })),
            },
          },
          include: withSuppliers,
        });
      });
      return toProduct(row);
    } catch (e) {
      if (isPrismaError(e, 'P2002')) throw skuTaken();
      throw e;
    }
  }

  // One transaction: read the saved product, check the result of the change, then write it
  async update(id: number, dto: UpdateProductDto) {
    const { supplierIds, preferredSupplierId, ...fields } = dto;
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.product.findUnique({
          where: { id },
          include: withSuppliers,
        });
        if (!saved) throw new NotFoundException('Not found');
        const before = toProduct(saved);

        // A PATCH may send only one of two fields that are checked together
        const ids = supplierIds ?? before.supplierIds;
        const preferred =
          preferredSupplierId !== undefined
            ? preferredSupplierId
            : before.preferredSupplierId;
        if (ids.length ? !ids.includes(preferred ?? -1) : preferred !== null) {
          throw badField('preferredSupplierId', 'Choose a preferred supplier');
        }
        const reorder = fields.reorderLevel ?? before.reorderLevel;
        const target = fields.targetLevel ?? before.targetLevel;
        if (target <= reorder) {
          throw badField(
            'targetLevel',
            'Target level must be higher than the reorder level',
          );
        }

        await this.checkLinks(tx, fields.categoryId, supplierIds ?? []);
        return tx.product.update({
          where: { id },
          data: {
            ...fields,
            suppliers: {
              deleteMany: {},
              create: ids.map((supplierId) => ({
                supplierId,
                isPreferred: supplierId === preferred,
              })),
            },
          },
          include: withSuppliers,
        });
      });
      return toProduct(row);
    } catch (e) {
      if (isPrismaError(e, 'P2002')) throw skuTaken();
      throw e;
    }
  }

  async setActive(id: number, isActive: boolean) {
    try {
      const row = await this.prisma.product.update({
        where: { id },
        data: { isActive },
        include: withSuppliers,
      });
      return toProduct(row);
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      throw e;
    }
  }

  // Its supplier links go with it; movements and write-offs keep it (the database refuses)
  async remove(id: number): Promise<void> {
    try {
      await this.prisma.product.delete({ where: { id } });
    } catch (e) {
      if (isPrismaError(e, 'P2025')) throw new NotFoundException('Not found');
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException('Archive it instead');
      }
      throw e;
    }
  }

  // The ids must exist; checked here so the form gets the message under the right field
  private async checkLinks(
    tx: Tx,
    categoryId: number | undefined,
    supplierIds: number[],
  ) {
    if (categoryId !== undefined) {
      const category = await tx.category.findUnique({
        where: { id: categoryId },
      });
      if (!category) throw badField('categoryId', 'Choose a category');
    }
    if (supplierIds.length) {
      const found = await tx.supplier.count({
        where: { id: { in: supplierIds } },
      });
      if (found !== supplierIds.length) {
        throw badField('supplierIds', 'Choose a supplier');
      }
    }
  }
}
