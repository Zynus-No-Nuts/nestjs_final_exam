import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  DiscountType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

interface MemUser {
  id: string;
  username: string;
  email: string;
  password: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: Role;
  refreshTokenHash: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemAddress {
  id: string;
  userId: string;
  recipientName: string;
  phone: string;
  street: string;
  ward: string | null;
  district: string;
  city: string;
  country: string;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price: Prisma.Decimal;
  stock: number;
  images: string[];
  isActive: boolean;
  categoryId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemCart {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemCartItem {
  id: string;
  cartId: string;
  productId: string;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  productSku: string;
  unitPrice: Prisma.Decimal;
  quantity: number;
  subtotal: Prisma.Decimal;
  createdAt: Date;
}

interface MemOrder {
  id: string;
  orderNumber: string;
  userId: string;
  addressId: string | null;
  shippingAddress: Record<string, unknown>;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentTransactionId: string | null;
  totalAmount: Prisma.Decimal;
  note: string | null;
  paidAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items: MemOrderItem[];
}

function ensureTestEnv(): void {
  process.env.NODE_ENV ??= 'test';
  process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/ecommerce_test?schema=public';
  process.env.JWT_ACCESS_SECRET ??= 'e2e-test-access-secret-key-min-32-chars-long';
  process.env.JWT_ACCESS_EXPIRES_IN ??= '15m';
  process.env.JWT_REFRESH_SECRET ??= 'e2e-test-refresh-secret-key-min-32-chars-long';
  process.env.JWT_REFRESH_EXPIRES_IN ??= '7d';
}

function pickSelect<T extends Record<string, unknown>>(
  row: T,
  select?: Record<string, unknown>,
): Record<string, unknown> {
  if (!select) return { ...row };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(select)) {
    if (v === true) out[k] = row[k];
  }
  return out;
}

describe('Cart, Checkout Transactions, Payments & Orders State Machine (e2e)', () => {
  let app: INestApplication<App>;
  let users: MemUser[];
  let addresses: MemAddress[];
  let products: MemProduct[];
  let carts: MemCart[];
  let cartItems: MemCartItem[];
  let orders: MemOrder[];
  let coupons: Array<{
    id: string;
    code: string;
    discountType: DiscountType;
    discountValue: Prisma.Decimal;
    minOrderAmount: Prisma.Decimal;
    maxDiscount: Prisma.Decimal | null;
    usageLimit: number | null;
    usedCount: number;
    expiresAt: Date | null;
    isActive: boolean;
  }>;
  let mockPrisma: Record<string, unknown>;
  let ids: {
    activeProdId: string;
    flagshipProdId: string;
    accessoryProdId: string;
    outOfStockProdId: string;
    inactiveProdId: string;
  };
  let tokenA: string;
  let tokenB: string;
  let adminToken: string;

  beforeEach(async () => {
    ensureTestEnv();
    const now = new Date();
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    const catId = randomUUID();

    ids = {
      activeProdId: randomUUID(),
      flagshipProdId: randomUUID(),
      accessoryProdId: randomUUID(),
      outOfStockProdId: randomUUID(),
      inactiveProdId: randomUUID(),
    };

    users = [
      {
        id: randomUUID(),
        username: 'admin',
        email: 'admin@ecommerce.local',
        password: adminHash,
        fullName: 'System Administrator',
        phone: '0900000001',
        avatarUrl: null,
        role: Role.ADMIN,
        refreshTokenHash: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ];
    addresses = [];
    products = [
      {
        id: ids.activeProdId,
        name: 'iPhone 16 Pro',
        slug: 'iphone-16-pro',
        sku: 'SKU-IP16P',
        description: 'Active smartphone',
        price: new Prisma.Decimal('28990000.00'),
        stock: 5,
        images: [],
        isActive: true,
        categoryId: catId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.flagshipProdId,
        name: 'Samsung Galaxy S25 Ultra',
        slug: 'samsung-galaxy-s25-ultra',
        sku: 'SKU-S25U',
        description: 'Flagship phone',
        price: new Prisma.Decimal('32990000.00'),
        stock: 8,
        images: [],
        isActive: true,
        categoryId: catId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.accessoryProdId,
        name: 'Anker 65W GaN Charger',
        slug: 'anker-65w-gan-charger',
        sku: 'SKU-ANKER65',
        description: 'Fast charger',
        price: new Prisma.Decimal('890000.00'),
        stock: 20,
        images: [],
        isActive: true,
        categoryId: catId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.outOfStockProdId,
        name: 'Sold Out Phone',
        slug: 'sold-out-phone',
        sku: 'SKU-SOLD-OUT',
        description: 'Out of stock',
        price: new Prisma.Decimal('15000000.00'),
        stock: 0,
        images: [],
        isActive: true,
        categoryId: catId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.inactiveProdId,
        name: 'Draft Hidden Phone',
        slug: 'draft-hidden-phone',
        sku: 'SKU-DRAFT',
        description: 'Inactive',
        price: new Prisma.Decimal('19000000.00'),
        stock: 10,
        images: [],
        isActive: false,
        categoryId: catId,
        createdAt: now,
        updatedAt: now,
      },
    ];
    carts = [];
    cartItems = [];
    orders = [];
    coupons = [
      {
        id: randomUUID(),
        code: 'WELCOME10',
        discountType: DiscountType.PERCENT,
        discountValue: new Prisma.Decimal('10.00'),
        minOrderAmount: new Prisma.Decimal('1000000.00'),
        maxDiscount: new Prisma.Decimal('2000000.00'),
        usageLimit: 1,
        usedCount: 0,
        expiresAt: null,
        isActive: true,
      },
    ];

    mockPrisma = {
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      // Full snapshot/rollback transaction semantics
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => {
        const snapProducts = products.map((p) => ({
          ...p,
          price: new Prisma.Decimal(p.price.toString()),
        }));
        const snapCartItems = cartItems.map((ci) => ({ ...ci }));
        const snapOrders = orders.map((o) => ({
          ...o,
          totalAmount: new Prisma.Decimal(o.totalAmount.toString()),
          shippingAddress: { ...o.shippingAddress },
          items: o.items.map((it) => ({
            ...it,
            unitPrice: new Prisma.Decimal(it.unitPrice.toString()),
            subtotal: new Prisma.Decimal(it.subtotal.toString()),
          })),
        }));
        try {
          return await cb(mockPrisma);
        } catch (err) {
          products.splice(0, products.length, ...snapProducts);
          cartItems.splice(0, cartItems.length, ...snapCartItems);
          orders.splice(0, orders.length, ...snapOrders);
          throw err;
        }
      },
      user: {
        findFirst: ({ where }: { where: { OR?: Array<{ username?: string; email?: string }> } }) =>
          users.find((u) =>
            where.OR?.some(
              (c) => (c.username && u.username === c.username) || (c.email && u.email === c.email),
            ),
          ) ?? null,
        findUnique: ({
          where,
          select,
        }: {
          where: { id?: string; username?: string };
          select?: Record<string, unknown>;
        }) => {
          const found = users.find(
            (u) =>
              (where.id && u.id === where.id) || (where.username && u.username === where.username),
          );
          return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
        },
        create: ({
          data,
          select,
        }: {
          data: Partial<MemUser> & { cart?: { create: Record<string, never> } };
          select?: Record<string, unknown>;
        }) => {
          const created: MemUser = {
            id: randomUUID(),
            username: data.username!,
            email: data.email!,
            password: data.password!,
            fullName: data.fullName!,
            phone: null,
            avatarUrl: null,
            role: Role.CUSTOMER,
            refreshTokenHash: null,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          users.push(created);
          if (data.cart) {
            carts.push({
              id: randomUUID(),
              userId: created.id,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          }
          return pickSelect(created as unknown as Record<string, unknown>, select);
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemUser> }) => {
          const user = users.find((u) => u.id === where.id)!;
          Object.assign(user, data);
          return user;
        },
      },
      address: {
        count: ({ where }: { where: { userId: string } }) =>
          addresses.filter((a) => a.userId === where.userId).length,
        findFirst: ({ where }: { where: { id?: string; userId: string } }) =>
          addresses.find((a) => a.userId === where.userId && (!where.id || a.id === where.id)) ??
          null,
        update: ({ where, data }: { where: { id: string }; data: Partial<MemAddress> }) => {
          const addr = addresses.find((a) => a.id === where.id)!;
          Object.assign(addr, data);
          return { ...addr };
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { userId: string; isDefault?: boolean };
          data: Partial<MemAddress>;
        }) => {
          let count = 0;
          for (const a of addresses) {
            if (a.userId !== where.userId) continue;
            if (where.isDefault !== undefined && a.isDefault !== where.isDefault) continue;
            Object.assign(a, data);
            count++;
          }
          return { count };
        },
        create: ({ data }: { data: Partial<MemAddress> }) => {
          const created: MemAddress = {
            id: randomUUID(),
            userId: data.userId!,
            recipientName: data.recipientName!,
            phone: data.phone!,
            street: data.street!,
            ward: data.ward ?? null,
            district: data.district!,
            city: data.city!,
            country: data.country ?? 'Vietnam',
            postalCode: data.postalCode ?? null,
            isDefault: data.isDefault ?? false,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          addresses.push(created);
          return { ...created };
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = addresses.findIndex((a) => a.id === where.id);
          return addresses.splice(idx, 1)[0];
        },
      },
      product: {
        findUnique: ({ where }: { where: { id?: string } }) =>
          products.find((p) => p.id === where.id) ?? null,
        update: ({
          where,
          data,
        }: {
          where: { id: string };
          data: { stock?: number | { increment?: number; decrement?: number } };
        }) => {
          const prod = products.find((p) => p.id === where.id)!;
          if (typeof data.stock === 'number') prod.stock = data.stock;
          else if (data.stock?.increment !== undefined) prod.stock += data.stock.increment;
          else if (data.stock?.decrement !== undefined) prod.stock -= data.stock.decrement;
          return prod;
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { id: string; isActive?: boolean; stock?: { gte: number } };
          data: { stock: { decrement: number } };
        }) => {
          const prod = products.find((p) => p.id === where.id);
          if (!prod) return { count: 0 };
          if (where.isActive !== undefined && prod.isActive !== where.isActive) return { count: 0 };
          if (where.stock?.gte !== undefined && prod.stock < where.stock.gte) return { count: 0 };
          prod.stock -= data.stock.decrement;
          return { count: 1 };
        },
      },
      cart: {
        upsert: ({ where }: { where: { userId: string } }) => {
          let cart = carts.find((c) => c.userId === where.userId);
          if (!cart) {
            cart = {
              id: randomUUID(),
              userId: where.userId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            carts.push(cart);
          }
          return cart;
        },
        findUnique: ({ where }: { where: { userId: string } }) => {
          const cart = carts.find((c) => c.userId === where.userId);
          if (!cart) return null;
          return {
            ...cart,
            items: cartItems
              .filter((ci) => ci.cartId === cart.id)
              .map((ci) => ({ ...ci, product: products.find((p) => p.id === ci.productId)! })),
          };
        },
        findUniqueOrThrow: ({ where }: { where: { userId: string } }) => {
          const cart = carts.find((c) => c.userId === where.userId)!;
          return {
            ...cart,
            items: cartItems
              .filter((ci) => ci.cartId === cart.id)
              .map((ci) => ({ ...ci, product: products.find((p) => p.id === ci.productId)! })),
          };
        },
      },
      cartItem: {
        findUnique: ({
          where,
          include,
        }: {
          where: { cartId_productId: { cartId: string; productId: string } };
          include?: { product?: unknown };
        }) => {
          const found = cartItems.find(
            (ci) =>
              ci.cartId === where.cartId_productId.cartId &&
              ci.productId === where.cartId_productId.productId,
          );
          if (!found) return null;
          return include?.product
            ? { ...found, product: products.find((p) => p.id === found.productId)! }
            : { ...found };
        },
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { cartId_productId: { cartId: string; productId: string } };
          update: { quantity: number };
          create: { cartId: string; productId: string; quantity: number };
        }) => {
          const existing = cartItems.find(
            (ci) =>
              ci.cartId === where.cartId_productId.cartId &&
              ci.productId === where.cartId_productId.productId,
          );
          if (existing) {
            existing.quantity = update.quantity;
            return { ...existing };
          }
          const created: MemCartItem = {
            id: randomUUID(),
            cartId: create.cartId,
            productId: create.productId,
            quantity: create.quantity,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          cartItems.push(created);
          return { ...created };
        },
        update: ({ where, data }: { where: { id: string }; data: { quantity: number } }) => {
          const item = cartItems.find((ci) => ci.id === where.id)!;
          item.quantity = data.quantity;
          return { ...item };
        },
        deleteMany: ({ where }: { where: { cartId: string; productId?: string } }) => {
          let count = 0;
          for (let i = cartItems.length - 1; i >= 0; i--) {
            const ci = cartItems[i];
            if (
              ci.cartId === where.cartId &&
              (!where.productId || ci.productId === where.productId)
            ) {
              cartItems.splice(i, 1);
              count++;
            }
          }
          return { count };
        },
      },
      order: {
        create: ({
          data,
        }: {
          data: Omit<MemOrder, 'id' | 'createdAt' | 'updatedAt' | 'items'> & {
            items: { create: Array<Omit<MemOrderItem, 'id' | 'orderId' | 'createdAt'>> };
          };
        }) => {
          const orderId = randomUUID();
          const created: MemOrder = {
            id: orderId,
            orderNumber: data.orderNumber,
            userId: data.userId,
            addressId: data.addressId ?? null,
            shippingAddress: { ...data.shippingAddress },
            status: data.status,
            paymentMethod: data.paymentMethod,
            paymentStatus: data.paymentStatus,
            paymentTransactionId: null,
            totalAmount: data.totalAmount,
            note: data.note ?? null,
            paidAt: null,
            cancelledAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            items: data.items.create.map((it) => ({
              ...it,
              id: randomUUID(),
              orderId,
              createdAt: new Date(),
            })),
          };
          orders.push(created);
          return { ...created };
        },
        findUnique: ({ where }: { where: { id: string } }) =>
          orders.find((o) => o.id === where.id) ?? null,
        findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
          orders.find((o) => o.id === where.id)!,
        findMany: ({ where }: { where?: { userId?: string; status?: OrderStatus } } = {}) =>
          orders.filter(
            (o) =>
              (!where?.userId || o.userId === where.userId) &&
              (!where?.status || o.status === where.status),
          ),
        count: ({ where }: { where?: { userId?: string; status?: OrderStatus } } = {}) =>
          orders.filter(
            (o) =>
              (!where?.userId || o.userId === where.userId) &&
              (!where?.status || o.status === where.status),
          ).length,
        updateMany: ({
          where,
          data,
        }: {
          where: { id: string; status: OrderStatus };
          data: Partial<MemOrder>;
        }) => {
          const ord = orders.find((o) => o.id === where.id && o.status === where.status);
          if (!ord) return { count: 0 };
          Object.assign(ord, data, { updatedAt: new Date() });
          return { count: 1 };
        },
      },
      coupon: {
        findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
          coupons.find(
            (c) => (where.id && c.id === where.id) || (where.code && c.code === where.code),
          ) ?? null,
        updateMany: ({
          where,
          data,
        }: {
          where: { id: string; isActive?: boolean; usedCount?: { lt: number } };
          data: { usedCount: { increment: number } };
        }) => {
          const c = coupons.find((x) => x.id === where.id);
          if (!c) return { count: 0 };
          if (where.isActive !== undefined && c.isActive !== where.isActive) return { count: 0 };
          if (where.usedCount?.lt !== undefined && !(c.usedCount < where.usedCount.lt)) {
            return { count: 0 };
          }
          c.usedCount += data.usedCount.increment;
          return { count: 1 };
        },
        update: ({
          where,
          data,
        }: {
          where: { id: string };
          data: { usedCount: { increment: number } };
        }) => {
          const c = coupons.find((x) => x.id === where.id)!;
          c.usedCount += data.usedCount.increment;
          return c;
        },
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'shopper_a', email: 'shopper_a@example.com', password: '12345' })
      .expect(201);
    tokenA = (regA.body as { data: { accessToken: string } }).data.accessToken;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'shopper_b', email: 'shopper_b@example.com', password: '12345' })
      .expect(201);
    tokenB = (regB.body as { data: { accessToken: string } }).data.accessToken;

    const loginAdm = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123456' })
      .expect(200);
    adminToken = (loginAdm.body as { data: { accessToken: string } }).data.accessToken;
  });

  afterEach(async () => {
    await app.close();
  });

  async function createAddress(token: string, street = '123 Le Loi') {
    const res = await request(app.getHttpServer())
      .post('/api/v1/users/addresses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        recipientName: 'Buyer Name',
        phone: '0901234567',
        street,
        district: 'District 1',
        city: 'Ho Chi Minh City',
      })
      .expect(201);
    return (res.body as { data: { id: string } }).data;
  }

  async function placeOrder(token: string, method: PaymentMethod, qty = 1) {
    await createAddress(token);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: ids.activeProdId, quantity: qty })
      .expect(201);
    const res = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentMethod: method })
      .expect(201);
    return (res.body as { data: { id: string } }).data.id;
  }

  it('validates cart stock cumulatively, computes exact decimal totals, updates, removes, and clears', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.inactiveProdId, quantity: 1 })
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.outOfStockProdId, quantity: 1 })
      .expect(400);

    // Add 3 (stock=5) -> OK; add 3 more (cumulative 6 > 5) -> 400
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.activeProdId, quantity: 3 })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.activeProdId, quantity: 3 })
      .expect(400);

    // Add 2 accessories -> 3*28990000 + 2*890000 = 88750000.00
    const cartRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.accessoryProdId, quantity: 2 })
      .expect(201);
    expect(
      (cartRes.body as { data: { totalItems: number; totalAmount: string } }).data,
    ).toMatchObject({
      totalItems: 5,
      totalAmount: '88750000.00',
    });

    // Update, remove, clear
    await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${ids.activeProdId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quantity: 1 })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/cart/items/${ids.accessoryProdId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/cart/items/${ids.accessoryProdId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
    const cleared = await request(app.getHttpServer())
      .delete('/api/v1/cart')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(
      (cleared.body as { data: { totalItems: number; totalAmount: string } }).data,
    ).toMatchObject({
      totalItems: 0,
      totalAmount: '0.00',
    });
  });

  it('rolls back ALL stock deductions and keeps cart intact on multi-item checkout failure', async () => {
    await createAddress(tokenA);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.activeProdId, quantity: 2 })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.flagshipProdId, quantity: 3 })
      .expect(201);

    // Concurrent stock drop on second item before checkout
    products.find((p) => p.id === ids.flagshipProdId)!.stock = 1;

    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(409);

    expect(products.find((p) => p.id === ids.activeProdId)?.stock).toBe(5);
    expect(products.find((p) => p.id === ids.flagshipProdId)?.stock).toBe(1);
    expect(orders).toHaveLength(0);
    const cartAfter = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect((cartAfter.body as { data: { totalItems: number } }).data.totalItems).toBe(5);
  });

  it('snapshots shipping address immutably on checkout and rejects cross-user addressId', async () => {
    const addrB = await createAddress(tokenB, '999 User B Street');
    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ addressId: addrB.id, paymentMethod: PaymentMethod.MOCK })
      .expect(400);

    const addrA = await createAddress(tokenA, '100 Original Street');
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.activeProdId, quantity: 1 })
      .expect(201);
    const checkoutRes = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ addressId: addrA.id, paymentMethod: PaymentMethod.MOCK })
      .expect(201);
    const orderId = (checkoutRes.body as { data: { id: string } }).data.id;

    // Mutate and delete original address -> snapshot must remain unchanged
    await request(app.getHttpServer())
      .patch(`/api/v1/users/addresses/${addrA.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ street: '999 Mutated Street' })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/users/addresses/${addrA.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(
      (detail.body as { data: { shippingAddress: { street: string } } }).data.shippingAddress
        .street,
    ).toBe('100 Original Street');
  });

  it('handles payments (MOCK fail/retry/success, COD, IDOR 403, TOCTOU 409) and double-pay guard', async () => {
    const methodsRes = await request(app.getHttpServer())
      .get('/api/v1/payments/methods')
      .expect(200);
    expect((methodsRes.body as { data: PaymentMethod[] }).data).toEqual(
      expect.arrayContaining([PaymentMethod.MOCK, PaymentMethod.COD]),
    );

    const orderId = await placeOrder(tokenA, PaymentMethod.MOCK, 1);

    // IDOR: User B cannot pay User A's order -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(403);

    // Simulated failure keeps order PENDING
    const failRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK, simulateFailure: true })
      .expect(201);
    expect(
      (failRes.body as { data: { order: { status: OrderStatus; paymentStatus: PaymentStatus } } })
        .data.order,
    ).toMatchObject({ status: OrderStatus.PENDING, paymentStatus: PaymentStatus.FAILED });

    // TOCTOU race -> 409 Conflict
    const orderDelegate = mockPrisma.order as { updateMany: (...args: unknown[]) => unknown };
    vi.spyOn(orderDelegate, 'updateMany').mockReturnValueOnce({ count: 0 });
    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(409);

    // Valid MOCK payment -> PAID; paying again -> 400
    const okRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(201);
    expect((okRes.body as { data: { order: { status: OrderStatus } } }).data.order.status).toBe(
      OrderStatus.PAID,
    );

    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(400);
  });

  it('enforces full order state machine (MOCK & COD), cancellation refund/stock restore, and IDOR', async () => {
    // MOCK: PENDING -> SHIPPING blocked (400); PENDING -> PAID -> SHIPPING -> DELIVERED allowed; terminal blocked
    const mockId = await placeOrder(tokenA, PaymentMethod.MOCK, 1);

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${mockId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${mockId}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.SHIPPING })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.PAID })
      .expect(200);

    // Customer cannot cancel PAID order -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/orders/${mockId}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.SHIPPING })
      .expect(200);

    // Admin cannot cancel SHIPPING order -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.CANCELLED })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(200);

    // Terminal DELIVERED cannot transition -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${mockId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.PAID })
      .expect(400);

    // COD: PENDING -> SHIPPING -> DELIVERED auto-marks paymentStatus=SUCCESS
    const codId = await placeOrder(tokenA, PaymentMethod.COD, 1);
    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${codId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.SHIPPING })
      .expect(200);
    const codDeliv = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${codId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(200);
    expect(
      (codDeliv.body as { data: { paymentStatus: PaymentStatus; paidAt: string | null } }).data,
    ).toMatchObject({ paymentStatus: PaymentStatus.SUCCESS });

    // Admin cancels PAID order -> REFUNDED + stock restored
    const stockBefore = products.find((p) => p.id === ids.activeProdId)!.stock;
    const paidId = await placeOrder(tokenA, PaymentMethod.MOCK, 2);
    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${paidId}/pay`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK })
      .expect(201);
    const cancelled = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${paidId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.CANCELLED })
      .expect(200);
    expect(
      (cancelled.body as { data: { status: OrderStatus; paymentStatus: PaymentStatus } }).data,
    ).toMatchObject({ status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.REFUNDED });
    expect(products.find((p) => p.id === ids.activeProdId)!.stock).toBe(stockBefore);
  });

  it('applies coupon atomically on checkout, enforces usageLimit, and rolls back stock if coupon fails', async () => {
    await createAddress(tokenA);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: ids.activeProdId, quantity: 1 })
      .expect(201);

    // Invalid coupon -> 400 and stock MUST stay 5 (rolled back)
    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK, couponCode: 'INVALID_CODE' })
      .expect(400);
    expect(products.find((p) => p.id === ids.activeProdId)!.stock).toBe(5);

    // Valid WELCOME10 (10% of 28,990,000 capped at maxDiscount 2,000,000 -> 26,990,000)
    const okRes = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ paymentMethod: PaymentMethod.MOCK, couponCode: 'WELCOME10' })
      .expect(201);
    const okOrder = (
      okRes.body as { data: { totalAmount: string; couponCode: string; discountAmount: string } }
    ).data;
    expect(Number(okOrder.totalAmount)).toBe(26990000);
    expect(coupons[0].usedCount).toBe(1);

    // Second user tries exhausted WELCOME10 (usageLimit=1) -> 400 and stock remains 4
    await createAddress(tokenB);
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ productId: ids.activeProdId, quantity: 1 })
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ paymentMethod: PaymentMethod.MOCK, couponCode: 'WELCOME10' })
      .expect(400);
    expect(products.find((p) => p.id === ids.activeProdId)!.stock).toBe(4);
  });
});
