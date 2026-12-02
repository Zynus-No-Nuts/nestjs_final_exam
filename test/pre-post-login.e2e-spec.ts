import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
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

interface MemCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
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

function pickSelect<T extends Record<string, unknown>>(
  row: T,
  select?: Record<string, boolean>,
): Record<string, unknown> {
  if (!select) return { ...row };
  const out: Record<string, unknown> = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) out[key] = row[key];
  }
  return out;
}

function createInMemoryPrisma(adminPasswordHash: string) {
  const now = new Date();
  const catId = randomUUID();
  const activeProdId = randomUUID();
  const outOfStockProdId = randomUUID();
  const inactiveProdId = randomUUID();

  const users: MemUser[] = [
    {
      id: randomUUID(),
      username: 'admin',
      email: 'admin@ecommerce.local',
      password: adminPasswordHash,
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

  const addresses: MemAddress[] = [];
  const categories: MemCategory[] = [
    {
      id: catId,
      name: 'Smartphones',
      slug: 'smartphones',
      description: 'Phones',
      parentId: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const products: MemProduct[] = [
    {
      id: activeProdId,
      name: 'iPhone 16 Pro',
      slug: 'iphone-16-pro',
      sku: 'SKU-IP16P',
      description: 'Active in-stock product',
      price: new Prisma.Decimal('28990000.00'),
      stock: 5,
      images: ['https://images.unsplash.com/photo-1592750475338-74b7b21085ab'],
      isActive: true,
      categoryId: catId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: outOfStockProdId,
      name: 'Sold Out Phone',
      slug: 'sold-out-phone',
      sku: 'SKU-SOLD-OUT',
      description: 'Out of stock product',
      price: new Prisma.Decimal('15000000.00'),
      stock: 0,
      images: [],
      isActive: true,
      categoryId: catId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: inactiveProdId,
      name: 'Draft Hidden Phone',
      slug: 'draft-hidden-phone',
      sku: 'SKU-DRAFT',
      description: 'Inactive product',
      price: new Prisma.Decimal('19000000.00'),
      stock: 10,
      images: [],
      isActive: false,
      categoryId: catId,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const carts: MemCart[] = [];
  const cartItems: MemCartItem[] = [];
  const orders: MemOrder[] = [];

  const mockPrisma: Record<string, unknown> = {
    onModuleInit: vi.fn(),
    onModuleDestroy: vi.fn(),
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => cb(mockPrisma),
    user: {
      findFirst: ({
        where,
        select,
      }: {
        where: { OR?: Array<{ username?: string; email?: string }> };
        select?: Record<string, boolean>;
      }) => {
        const found = users.find((u) =>
          where.OR?.some(
            (cond) =>
              (cond.username && u.username === cond.username) ||
              (cond.email && u.email === cond.email),
          ),
        );
        return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
      },
      findUnique: ({
        where,
        select,
      }: {
        where: { id?: string; username?: string; email?: string };
        select?: Record<string, boolean>;
      }) => {
        const found = users.find(
          (u) =>
            (where.id && u.id === where.id) ||
            (where.username && u.username === where.username) ||
            (where.email && u.email === where.email),
        );
        return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
      },
      findMany: ({ select }: { select?: Record<string, boolean> }) =>
        users.map((u) => pickSelect(u as unknown as Record<string, unknown>, select)),
      count: () => users.length,
      create: ({
        data,
        select,
      }: {
        data: Partial<MemUser> & { cart?: { create: Record<string, never> } };
        select?: Record<string, boolean>;
      }) => {
        const created: MemUser = {
          id: randomUUID(),
          username: data.username!,
          email: data.email!,
          password: data.password!,
          fullName: data.fullName!,
          phone: data.phone ?? null,
          avatarUrl: data.avatarUrl ?? null,
          role: data.role ?? Role.CUSTOMER,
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
      update: ({
        where,
        data,
        select,
      }: {
        where: { id: string };
        data: Partial<MemUser>;
        select?: Record<string, boolean>;
      }) => {
        const user = users.find((u) => u.id === where.id)!;
        Object.assign(user, data, { updatedAt: new Date() });
        return pickSelect(user as unknown as Record<string, unknown>, select);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { id?: string; refreshTokenHash?: { not: null } };
        data: Partial<MemUser>;
      }) => {
        let count = 0;
        for (const u of users) {
          if (where.id && u.id !== where.id) continue;
          if (where.refreshTokenHash?.not === null && u.refreshTokenHash === null) continue;
          Object.assign(u, data);
          count++;
        }
        return { count };
      },
    },
    address: {
      count: ({ where }: { where: { userId: string } }) =>
        addresses.filter((a) => a.userId === where.userId).length,
      findMany: ({ where }: { where: { userId: string } }) =>
        addresses.filter((a) => a.userId === where.userId),
      findFirst: ({ where }: { where: { id?: string; userId: string } }) =>
        addresses.find((a) => a.userId === where.userId && (!where.id || a.id === where.id)) ??
        null,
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
        return created;
      },
      delete: ({ where }: { where: { id: string } }) => {
        const idx = addresses.findIndex((a) => a.id === where.id);
        return addresses.splice(idx, 1)[0];
      },
    },
    category: {
      findMany: () =>
        categories.map((c) => ({
          ...c,
          parent: null,
          _count: {
            products: products.filter((p) => p.categoryId === c.id).length,
            children: 0,
          },
        })),
      findUnique: ({ where }: { where: { id: string } }) =>
        categories.find((c) => c.id === where.id) ?? null,
    },
    product: {
      findMany: ({
        where,
      }: {
        where?: {
          isActive?: boolean;
          stock?: { gt?: number; equals?: number };
        };
      }) => {
        return products
          .filter((p) => {
            if (where?.isActive !== undefined && p.isActive !== where.isActive) return false;
            if (where?.stock?.gt !== undefined && !(p.stock > where.stock.gt)) return false;
            if (where?.stock?.equals !== undefined && p.stock !== where.stock.equals) return false;
            return true;
          })
          .map((p) => ({
            ...p,
            category: categories.find((c) => c.id === p.categoryId) ?? null,
          }));
      },
      count: ({
        where,
      }: {
        where?: {
          isActive?: boolean;
          stock?: { gt?: number; equals?: number };
        };
      }) =>
        products.filter((p) => {
          if (where?.isActive !== undefined && p.isActive !== where.isActive) return false;
          if (where?.stock?.gt !== undefined && !(p.stock > where.stock.gt)) return false;
          if (where?.stock?.equals !== undefined && p.stock !== where.stock.equals) return false;
          return true;
        }).length,
      findUnique: ({ where }: { where: { id?: string; slug?: string } }) =>
        products.find(
          (p) => (where.id && p.id === where.id) || (where.slug && p.slug === where.slug),
        ) ?? null,
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { stock?: number | { increment?: number; decrement?: number } };
      }) => {
        const prod = products.find((p) => p.id === where.id)!;
        if (typeof data.stock === 'number') {
          prod.stock = data.stock;
        } else if (data.stock?.increment) {
          prod.stock += data.stock.increment;
        } else if (data.stock?.decrement) {
          prod.stock -= data.stock.decrement;
        }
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
            .map((ci) => ({
              ...ci,
              product: products.find((p) => p.id === ci.productId)!,
            })),
        };
      },
      findUniqueOrThrow: ({ where }: { where: { userId: string } }) => {
        const cart = carts.find((c) => c.userId === where.userId)!;
        return {
          ...cart,
          items: cartItems
            .filter((ci) => ci.cartId === cart.id)
            .map((ci) => ({
              ...ci,
              product: products.find((p) => p.id === ci.productId)!,
            })),
        };
      },
    },
    cartItem: {
      findUnique: ({
        where,
      }: {
        where: { cartId_productId: { cartId: string; productId: string } };
      }) =>
        cartItems.find(
          (ci) =>
            ci.cartId === where.cartId_productId.cartId &&
            ci.productId === where.cartId_productId.productId,
        ) ?? null,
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
          return existing;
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
        return created;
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
          shippingAddress: data.shippingAddress,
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
        return created;
      },
      findUnique: ({ where }: { where: { id: string } }) =>
        orders.find((o) => o.id === where.id) ?? null,
      findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
        orders.find((o) => o.id === where.id)!,
      findMany: ({ where }: { where?: { userId?: string; status?: OrderStatus } }) =>
        orders.filter(
          (o) =>
            (!where?.userId || o.userId === where.userId) &&
            (!where?.status || o.status === where.status),
        ),
      count: ({ where }: { where?: { userId?: string; status?: OrderStatus } }) =>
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
  };

  return { mockPrisma, ids: { activeProdId, outOfStockProdId, inactiveProdId }, products };
}

describe('Pre-Login & Post-Login Full E2E Flows', () => {
  let app: INestApplication<App>;
  let ids: { activeProdId: string; outOfStockProdId: string; inactiveProdId: string };
  let productsStore: MemProduct[];

  beforeAll(async () => {
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    const { mockPrisma, ids: seededIds, products } = createInMemoryPrisma(adminHash);
    ids = seededIds;
    productsStore = products;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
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
  });

  afterAll(async () => {
    await app.close();
  });

  // =========================================================================
  // 1. PRE-LOGIN (GUEST) FLOWS
  // =========================================================================
  describe('Pre-Login (Guest)', () => {
    it('allows public storefront browsing and hides inactive products from guests', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/products?includeInactive=true')
        .expect(200);

      const body = res.body as { data: Array<{ id: string; isActive: boolean }> };
      expect(body.data.every((p) => p.isActive)).toBe(true);
      expect(body.data.some((p) => p.id === ids.inactiveProdId)).toBe(false);
    });

    it('correctly filters out-of-stock products when ?inStock=false', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/products?inStock=false')
        .expect(200);

      const body = res.body as { data: Array<{ id: string; stock: number }> };
      expect(body.data).toHaveLength(1);
      expect(body.data[0].id).toBe(ids.outOfStockProdId);
      expect(body.data[0].stock).toBe(0);
    });

    it('blocks guests with 401 on all protected user, cart, order, and admin endpoints', async () => {
      await request(app.getHttpServer()).get('/api/v1/users/profile').expect(401);
      await request(app.getHttpServer()).get('/api/v1/users/addresses').expect(401);
      await request(app.getHttpServer()).get('/api/v1/cart').expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .send({ productId: ids.activeProdId, quantity: 1 })
        .expect(401);
      await request(app.getHttpServer()).post('/api/v1/orders/checkout').send({}).expect(401);
      await request(app.getHttpServer()).get('/api/v1/orders/my').expect(401);
      await request(app.getHttpServer()).get('/api/v1/orders').expect(401);
      await request(app.getHttpServer()).post('/api/v1/products').send({}).expect(401);
      await request(app.getHttpServer()).post('/api/v1/auth/logout').expect(401);
    });

    it('enforces strict DTO validation on /auth/register (email format, 5-char password, whitelist)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'validuser', email: 'abc@gmail', password: '12345' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'validuser', email: 'abc@gmail.com', password: '1234' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'validuser', email: 'abc@gmail.com', password: '12345', role: 'ADMIN' })
        .expect(400);
    });

    it('rejects login with invalid credentials with 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'nonexistent', password: '12345' })
        .expect(401);
    });
  });

  // =========================================================================
  // 2. POST-LOGIN (CUSTOMER & ADMIN) FLOWS
  // =========================================================================
  describe('Post-Login (Customer + RBAC + Token Rotation + Admin)', () => {
    let customerAccess = '';
    let customerRefresh = '';
    let adminAccess = '';
    let codOrderId = '';

    it('registers a customer with auto-generated user_xxxxxx name and logs in cleanly', async () => {
      const regRes = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'buyer01', email: 'buyer01@gmail.com', password: '12345' })
        .expect(201);

      const regBody = regRes.body as {
        data: {
          user: { username: string; fullName: string; role: Role };
          accessToken: string;
          refreshToken: string;
        };
      };
      expect(regBody.data.user.username).toBe('buyer01');
      expect(regBody.data.user.role).toBe(Role.CUSTOMER);
      expect(regBody.data.user.fullName).toMatch(/^user_[a-f0-9]{6}$/);

      customerAccess = regBody.data.accessToken;
      customerRefresh = regBody.data.refreshToken;
    });

    it('supports profile update, phone clearing, wrong-password 400 (not 401), and address creation', async () => {
      const profRes = await request(app.getHttpServer())
        .patch('/api/v1/users/profile')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ fullName: 'Nguyen Buyer', phone: '' })
        .expect(200);

      const profBody = profRes.body as { data: { fullName: string; phone: string | null } };
      expect(profBody.data.fullName).toBe('Nguyen Buyer');
      expect(profBody.data.phone).toBeNull();

      await request(app.getHttpServer())
        .patch('/api/v1/users/profile/password')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ currentPassword: 'wrong', newPassword: '54321' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/users/addresses')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({
          recipientName: 'Nguyen Buyer',
          phone: '0901234567',
          street: '123 Le Loi',
          district: 'District 1',
          city: 'Ho Chi Minh City',
        })
        .expect(201);
    });

    it('enforces cart stock check, checkout transaction, payment, and cancellation stock restoration', async () => {
      // Exceeding stock (5) -> 400
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ productId: ids.activeProdId, quantity: 99 })
        .expect(400);

      // Add 2 items -> 201
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ productId: ids.activeProdId, quantity: 2 })
        .expect(201);

      // Unconfigured payment method VNPAY -> 400
      await request(app.getHttpServer())
        .post('/api/v1/orders/checkout')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ paymentMethod: PaymentMethod.VNPAY })
        .expect(400);

      // Valid MOCK checkout -> deducts stock 5 -> 3
      const orderRes = await request(app.getHttpServer())
        .post('/api/v1/orders/checkout')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ paymentMethod: PaymentMethod.MOCK })
        .expect(201);

      const orderId = (orderRes.body as { data: { id: string } }).data.id;
      expect(productsStore.find((p) => p.id === ids.activeProdId)?.stock).toBe(3);

      // Cancel PENDING order -> restores stock 3 -> 5
      const cancelRes = await request(app.getHttpServer())
        .post(`/api/v1/orders/${orderId}/cancel`)
        .set('Authorization', `Bearer ${customerAccess}`)
        .expect(200);
      expect((cancelRes.body as { data: { status: OrderStatus } }).data.status).toBe(
        OrderStatus.CANCELLED,
      );
      expect(productsStore.find((p) => p.id === ids.activeProdId)?.stock).toBe(5);

      // Create a COD order for Admin shipping test later
      await request(app.getHttpServer())
        .post('/api/v1/cart/items')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ productId: ids.activeProdId, quantity: 1 })
        .expect(201);

      const codRes = await request(app.getHttpServer())
        .post('/api/v1/orders/checkout')
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ paymentMethod: PaymentMethod.COD })
        .expect(201);
      codOrderId = (codRes.body as { data: { id: string } }).data.id;
    });

    it('blocks CUSTOMER with 403 Forbidden on Admin endpoints', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${customerAccess}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/v1/orders')
        .set('Authorization', `Bearer ${customerAccess}`)
        .expect(403);
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${codOrderId}/status`)
        .set('Authorization', `Bearer ${customerAccess}`)
        .send({ status: OrderStatus.SHIPPING })
        .expect(403);
    });

    it('rotates refresh tokens, rejects old reused token, and revokes on logout', async () => {
      const oldRefresh = customerRefresh;
      const refreshRes = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${oldRefresh}`)
        .expect(200);

      const rotated = (refreshRes.body as { data: { accessToken: string; refreshToken: string } })
        .data;
      expect(rotated.refreshToken).not.toBe(oldRefresh);

      // Reusing old refresh token MUST fail with 403
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${oldRefresh}`)
        .expect(403);

      // Logout revokes the latest refresh token
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${rotated.accessToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${rotated.refreshToken}`)
        .expect(403);
    });

    it('allows ADMIN to view inactive products, list users, and ship/deliver COD orders directly', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'admin', password: 'Admin@123456' })
        .expect(200);

      adminAccess = (loginRes.body as { data: { accessToken: string } }).data.accessToken;

      // Admin CAN see inactive products with ?includeInactive=true
      const prodRes = await request(app.getHttpServer())
        .get('/api/v1/products?includeInactive=true')
        .set('Authorization', `Bearer ${adminAccess}`)
        .expect(200);
      expect(
        (prodRes.body as { data: Array<{ id: string }> }).data.some(
          (p) => p.id === ids.inactiveProdId,
        ),
      ).toBe(true);

      // Admin CAN list users (without password leak)
      const usersRes = await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${adminAccess}`)
        .expect(200);
      const userList = (usersRes.body as { data: Array<Record<string, unknown>> }).data;
      expect(userList.length).toBeGreaterThanOrEqual(2);
      expect(userList[0].password).toBeUndefined();

      // Admin transitions COD order PENDING -> SHIPPING -> DELIVERED (auto-marks PAID)
      await request(app.getHttpServer())
        .patch(`/api/v1/orders/${codOrderId}/status`)
        .set('Authorization', `Bearer ${adminAccess}`)
        .send({ status: OrderStatus.SHIPPING })
        .expect(200);

      const deliveredRes = await request(app.getHttpServer())
        .patch(`/api/v1/orders/${codOrderId}/status`)
        .set('Authorization', `Bearer ${adminAccess}`)
        .send({ status: OrderStatus.DELIVERED })
        .expect(200);

      const delivered = (
        deliveredRes.body as {
          data: { status: OrderStatus; paymentStatus: PaymentStatus; paidAt: string | null };
        }
      ).data;
      expect(delivered.status).toBe(OrderStatus.DELIVERED);
      expect(delivered.paymentStatus).toBe(PaymentStatus.SUCCESS);
      expect(delivered.paidAt).toBeTruthy();
    });
  });
});
