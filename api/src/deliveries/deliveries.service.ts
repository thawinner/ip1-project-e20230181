import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, StockMovement } from '../generated/prisma/client.js';
import { MAX_PER_PAGE } from '../common/page-query.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDeliveryDto } from './dto/create-delivery.dto.js';
import type { DeliveryLineDto } from './dto/delivery-line.dto.js';
import type { DeliveryQueryDto } from './dto/delivery-query.dto.js';

type Tx = Prisma.TransactionClient;

const withLines = {
  lines: { orderBy: { id: 'asc' } },
} satisfies Prisma.DeliveryInclude;

type DeliveryRow = Prisma.DeliveryGetPayload<{ include: typeof withLines }>;

export const toMovement = ({ unitCost, ...movement }: StockMovement) => ({
  ...movement,
  unitCost: unitCost.toNumber(),
});

const toDelivery = ({ lines, ...delivery }: DeliveryRow) => ({
  ...delivery,
  lines: lines.map(toMovement),
});

const badField = (field: string, message: string) =>
  new BadRequestException({ message, fields: { [field]: message } });

// The day in Phnom Penh (UTC+7), like "2026-11-24"
const phnomPenhDay = (date: Date) =>
  new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

@Injectable()
export class DeliveriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(query: DeliveryQueryDto) {
    const where: Prisma.DeliveryWhereInput = {
      supplierId: query.supplierId,
      // since = that day in Phnom Penh time, from midnight there
      receivedAt: query.since
        ? { gte: new Date(`${query.since}T00:00:00+07:00`) }
        : undefined,
    };
    const perPage = Math.min(query.perPage, MAX_PER_PAGE);
    const [total, rows] = await Promise.all([
      this.prisma.delivery.count({ where }),
      this.prisma.delivery.findMany({
        where,
        include: withLines,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * perPage,
        take: perPage,
      }),
    ]);
    return { items: rows.map(toDelivery), total, page: query.page, perPage };
  }

  async findOne(id: number) {
    const row = await this.prisma.delivery.findUnique({
      where: { id },
      include: withLines,
    });
    if (!row) throw new NotFoundException('Not found');
    return toDelivery(row);
  }

  // One transaction: the delivery, a PURCHASE movement per line and each product's new quantity.
  // If any line fails, nothing at all is saved.
  async create(dto: CreateDeliveryDto) {
    const row = await this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({
        where: { id: dto.supplierId },
      });
      if (!supplier) {
        throw badField('supplierId', 'Choose the supplier who delivered');
      }
      const delivery = await tx.delivery.create({
        data: {
          supplierId: dto.supplierId,
          invoiceNo: dto.invoiceNo || null,
          receivedById: await this.receiverId(tx),
        },
      });
      for (const [i, line] of dto.lines.entries()) {
        await this.receive(tx, delivery, line, `lines.${i}.productId`);
      }
      return tx.delivery.findUniqueOrThrow({
        where: { id: delivery.id },
        include: withLines,
      });
    });
    return toDelivery(row);
  }

  // The person who received it can add the next product on the same day; after that it is closed
  async addLine(id: number, line: DeliveryLineDto) {
    const movement = await this.prisma.$transaction(async (tx) => {
      const delivery = await tx.delivery.findUnique({
        where: { id },
        include: withLines,
      });
      if (!delivery) throw new NotFoundException('Not found');
      const sameDay =
        phnomPenhDay(delivery.receivedAt) === phnomPenhDay(new Date());
      if (delivery.receivedById !== (await this.receiverId(tx)) || !sameDay) {
        throw new ConflictException('This delivery can no longer be changed');
      }
      if (delivery.lines.some((l) => l.productId === line.productId)) {
        throw badField('productId', 'A product can be on a delivery only once');
      }
      return this.receive(tx, delivery, line, 'productId');
    });
    return toMovement(movement);
  }

  // One line: the quantity goes up, the movement records it, the supplier joins the product's list
  private async receive(
    tx: Tx,
    delivery: { id: number; supplierId: number; receivedById: number },
    line: DeliveryLineDto,
    field: string,
  ) {
    const product = await tx.product.findUnique({
      where: { id: line.productId },
      include: { suppliers: true },
    });
    if (!product) throw badField(field, 'Choose a product');
    if (!product.isActive) {
      throw new ConflictException('This product is archived. Restore it first');
    }

    // increment is done by PostgreSQL, so two deliveries at once cannot lose a change
    const updated = await tx.product.update({
      where: { id: product.id },
      data: { quantity: { increment: line.quantity } },
    });

    // Preferred only if the product had no supplier yet (a list is never without a preferred one)
    if (!product.suppliers.some((s) => s.supplierId === delivery.supplierId)) {
      await tx.productSupplier.create({
        data: {
          productId: product.id,
          supplierId: delivery.supplierId,
          isPreferred: product.suppliers.length === 0,
        },
      });
    }

    return tx.stockMovement.create({
      data: {
        productId: product.id,
        userId: delivery.receivedById,
        type: 'IN',
        reason: 'PURCHASE',
        change: line.quantity,
        quantityAfter: updated.quantity,
        unitCost: product.costPrice,
        deliveryId: delivery.id,
      },
    });
  }

  // Until login exists (M3) the receiver is the first active manager; M3 uses the logged-in user
  private async receiverId(tx: Tx) {
    const user = await tx.user.findFirst({
      where: { role: 'MANAGER', isActive: true },
      orderBy: { id: 'asc' },
    });
    if (!user) throw new Error('No active manager: run npx prisma db seed');
    return user.id;
  }
}
