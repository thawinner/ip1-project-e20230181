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
import type { ProductQueryDto } from './dto/product-query.dto.js';
import { MAX_PER_PAGE } from '../common/page-query.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';

// The supplier links are read with every product, to build supplierIds and preferredSupplierId
const withSuppliers = {
  suppliers: { orderBy: { supplierId: 'asc' } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof withSuppliers }>;
type Tx = Prisma.TransactionClient;

// The sort names in the contract, and the column each one uses
const SORT_COLUMNS: Record<
  string,
  keyof Prisma.ProductOrderByWithRelationInput
> = {
  name: 'name',
  quantity: 'quantity',
  reorder: 'reorderLevel',
  cost: 'costPrice',
};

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

  // GET /products: the filters combine; a page is { items, total, page, perPage }
  async findPage(query: ProductQueryDto) {
    const where = this.whereOf(query);
    const perPage = Math.min(query.perPage, MAX_PER_PAGE);
    const skip = (query.page - 1) * perPage;
    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      query.sort === 'value'
        ? this.pageByValue(where, query.dir, skip, perPage)
        : this.prisma.product.findMany({
            where,
            include: withSuppliers,
            // The name and then the id keep the order the same from page to page
            orderBy: [
              { [SORT_COLUMNS[query.sort]]: query.dir },
              { name: 'asc' },
              { id: 'asc' },
            ],
            skip,
            take: perPage,
          }),
    ]);
    return { items: rows.map(toProduct), total, page: query.page, perPage };
  }

  // GET /products/options: every product, only what pickers and counts need, no money
  async options() {
    const rows = await this.prisma.product.findMany({
      include: withSuppliers,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => {
      const p = toProduct(row);
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        categoryId: p.categoryId,
        supplierIds: p.supplierIds,
        preferredSupplierId: p.preferredSupplierId,
        quantity: p.quantity,
        reorderLevel: p.reorderLevel,
        isActive: p.isActive,
      };
    });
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

  private whereOf(query: ProductQueryDto): Prisma.ProductWhereInput {
    const and: Prisma.ProductWhereInput[] = [];
    if (query.status !== 'all')
      and.push({ isActive: query.status === 'active' });
    if (query.search) {
      const part = { contains: query.search, mode: 'insensitive' as const };
      and.push({ OR: [{ name: part }, { sku: part }] });
    }
    if (query.categoryId) and.push({ categoryId: query.categoryId });
    if (query.supplierId) {
      and.push({ suppliers: { some: { supplierId: query.supplierId } } });
    }
    if (query.stock?.length) {
      // Low = active and at or under the reorder level (a column compared with a column); out = 0
      const either: Prisma.ProductWhereInput[] = [];
      if (query.stock.includes('low')) {
        either.push({
          isActive: true,
          quantity: { lte: this.prisma.product.fields.reorderLevel },
        });
      }
      if (query.stock.includes('out')) either.push({ quantity: 0 });
      and.push({ OR: either });
    }
    return { AND: and };
  }

  // value = quantity × costPrice is not a column, so it is sorted here, then only one page is loaded
  private async pageByValue(
    where: Prisma.ProductWhereInput,
    dir: 'asc' | 'desc',
    skip: number,
    take: number,
  ) {
    const all = await this.prisma.product.findMany({
      where,
      select: { id: true, name: true, quantity: true, costPrice: true },
    });
    const sign = dir === 'asc' ? 1 : -1;
    const ids = all
      .map((p) => ({ ...p, value: p.quantity * p.costPrice.toNumber() }))
      .sort(
        (a, b) =>
          sign * (a.value - b.value) ||
          a.name.localeCompare(b.name) ||
          a.id - b.id,
      )
      .slice(skip, skip + take)
      .map((p) => p.id);
    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids } },
      include: withSuppliers,
    });
    return ids.map((id) => rows.find((r) => r.id === id)!);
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
