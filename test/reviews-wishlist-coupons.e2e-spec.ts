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

interface MemReview {
  id: string;
  userId: string;
  productId: string;
  rating: number;
  comment: string | null;
  isVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemWishlistItem {
  id: string;
  userId: string;
  productId: string;
  createdAt: Date;
}

interface MemCoupon {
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
  createdAt: Date;
  updatedAt: Date;
}

interface MemOrder {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  couponCode: string | null;
  discountAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  createdAt: Date;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    subtotal: Prisma.Decimal;
  }>;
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

describe('Reviews, Wishlist, Coupons, Analytics & Health (e2e)', () => {
  let app: INestApplication<App>;
  let users: MemUser[];
  let products: MemProduct[];
  let reviews: MemReview[];
  let wishlistItems: MemWishlistItem[];
  let coupons: MemCoupon[];
  let orders: MemOrder[];
  let prodId: string;
  let adminId: string;
  let customerAId: string;
  let tokenA: string;
  let tokenB: string;
  let adminToken: string;

  beforeEach(async () => {
    const now = new Date();
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    adminId = randomUUID();
    prodId = randomUUID();

    users = [
      {
        id: adminId,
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
    products = [
      {
        id: prodId,
        name: 'iPhone 16 Pro',
        slug: 'iphone-16-pro',
        sku: 'SKU-IP16P',
        description: 'Flagship phone',
        price: new Prisma.Decimal('20000000.00'),
        stock: 3,
        images: [],
        isActive: true,
        categoryId: randomUUID(),
        createdAt: now,
        updatedAt: now,
      },
    ];
    reviews = [];
    wishlistItems = [];
    coupons = [];
    orders = [];

    const mockPrisma = {
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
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
        count: ({ where }: { where?: { role?: Role } } = {}) =>
          users.filter((u) => !where?.role || u.role === where.role).length,
        create: ({
          data,
          select,
        }: {
          data: Partial<MemUser>;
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
          return pickSelect(created as unknown as Record<string, unknown>, select);
        },
        update: ({
          where,
          data,
          select,
        }: {
          where: { id: string };
          data: Partial<MemUser>;
          select?: Record<string, unknown>;
        }) => {
          const u = users.find((x) => x.id === where.id)!;
          Object.assign(u, data, { updatedAt: new Date() });
          return pickSelect(u as unknown as Record<string, unknown>, select);
        },
      },
      product: {
        findUnique: ({ where }: { where: { id?: string } }) =>
          products.find((p) => p.id === where.id) ?? null,
        findMany: ({ where }: { where?: { isActive?: boolean; stock?: { lte?: number } } } = {}) =>
          products.filter(
            (p) =>
              (where?.isActive === undefined || p.isActive === where.isActive) &&
              (where?.stock?.lte === undefined || p.stock <= where.stock.lte),
          ),
        count: () => products.length,
      },
      order: {
        findFirst: ({
          where,
        }: {
          where: {
            userId?: string;
            status?: OrderStatus;
            items?: { some?: { productId?: string } };
          };
        }) =>
          orders.find(
            (o) =>
              (!where.userId || o.userId === where.userId) &&
              (!where.status || o.status === where.status) &&
              (!where.items?.some?.productId ||
                o.items.some((it) => it.productId === where.items?.some?.productId)),
          ) ?? null,
        findMany: () => orders,
      },
      review: {
        findMany: ({ where }: { where: { productId: string } }) =>
          reviews
            .filter((r) => r.productId === where.productId)
            .map((r) => ({
              ...r,
              user: users.find((u) => u.id === r.userId)!,
            })),
        findUnique: ({ where }: { where: { id?: string } }) =>
          reviews.find((r) => r.id === where.id) ?? null,
        upsert: ({
          where,
          update,
          create,
        }: {
          where: { userId_productId: { userId: string; productId: string } };
          update: Partial<MemReview>;
          create: Partial<MemReview>;
        }) => {
          let existing = reviews.find(
            (r) =>
              r.userId === where.userId_productId.userId &&
              r.productId === where.userId_productId.productId,
          );
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
          } else {
            existing = {
              id: randomUUID(),
              userId: create.userId!,
              productId: create.productId!,
              rating: create.rating!,
              comment: create.comment ?? null,
              isVerified: create.isVerified ?? false,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            reviews.push(existing);
          }
          return { ...existing, user: users.find((u) => u.id === existing.userId)! };
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = reviews.findIndex((r) => r.id === where.id);
          return reviews.splice(idx, 1)[0];
        },
      },
      wishlistItem: {
        findMany: ({ where }: { where: { userId: string } }) =>
          wishlistItems
            .filter((w) => w.userId === where.userId)
            .map((w) => ({
              ...w,
              product: products.find((p) => p.id === w.productId)!,
            })),
        findUnique: ({
          where,
        }: {
          where: { userId_productId: { userId: string; productId: string } };
        }) =>
          wishlistItems.find(
            (w) =>
              w.userId === where.userId_productId.userId &&
              w.productId === where.userId_productId.productId,
          ) ?? null,
        create: ({ data }: { data: { userId: string; productId: string } }) => {
          const created: MemWishlistItem = {
            id: randomUUID(),
            userId: data.userId,
            productId: data.productId,
            createdAt: new Date(),
          };
          wishlistItems.push(created);
          return created;
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = wishlistItems.findIndex((w) => w.id === where.id);
          return wishlistItems.splice(idx, 1)[0];
        },
      },
      coupon: {
        findMany: () => coupons,
        findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
          coupons.find(
            (c) => (where.id && c.id === where.id) || (where.code && c.code === where.code),
          ) ?? null,
        create: ({ data }: { data: Partial<MemCoupon> }) => {
          const created: MemCoupon = {
            id: randomUUID(),
            code: data.code!,
            discountType: data.discountType!,
            discountValue: data.discountValue!,
            minOrderAmount: data.minOrderAmount ?? new Prisma.Decimal(0),
            maxDiscount: data.maxDiscount ?? null,
            usageLimit: data.usageLimit ?? null,
            usedCount: 0,
            expiresAt: data.expiresAt ?? null,
            isActive: data.isActive ?? true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          coupons.push(created);
          return created;
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemCoupon> }) => {
          const c = coupons.find((x) => x.id === where.id)!;
          Object.assign(c, data, { updatedAt: new Date() });
          return c;
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = coupons.findIndex((x) => x.id === where.id);
          return coupons.splice(idx, 1)[0];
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
      .send({ username: 'rev_a', email: 'rev_a@example.com', password: '12345' })
      .expect(201);
    const dataA = (regA.body as { data: { accessToken: string; user: { id: string } } }).data;
    tokenA = dataA.accessToken;
    customerAId = dataA.user.id;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'rev_b', email: 'rev_b@example.com', password: '12345' })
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

  it('GET /api/v1/health reports database status ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect((res.body as { data: { status: string; database: string } }).data).toMatchObject({
      status: 'ok',
      database: 'up',
    });
  });

  it('creates verified/unverified reviews, computes rating distribution, and enforces delete ownership', async () => {
    // Customer A has a DELIVERED order containing prodId -> isVerified = true
    orders.push({
      id: randomUUID(),
      orderNumber: 'ORD-20261203-DELIV1',
      userId: customerAId,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: null,
      discountAmount: new Prisma.Decimal(0),
      totalAmount: new Prisma.Decimal('20000000.00'),
      createdAt: new Date(),
      items: [
        {
          productId: prodId,
          productName: 'iPhone 16 Pro',
          quantity: 1,
          subtotal: new Prisma.Decimal('20000000.00'),
        },
      ],
    });

    const revARes = await request(app.getHttpServer())
      .post(`/api/v1/products/${prodId}/reviews`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ rating: 5, comment: 'Tuyệt vời!' })
      .expect(201);
    const revA = (revARes.body as { data: { id: string; isVerified: boolean } }).data;
    expect(revA.isVerified).toBe(true);

    // Customer B has no delivered order -> isVerified = false
    const revBRes = await request(app.getHttpServer())
      .post(`/api/v1/products/${prodId}/reviews`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ rating: 3, comment: 'Ổn áp' })
      .expect(201);
    expect((revBRes.body as { data: { isVerified: boolean } }).data.isVerified).toBe(false);

    // Public summary -> averageRating = 4.0, totalReviews = 2
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/products/${prodId}/reviews`)
      .expect(200);
    expect(
      (listRes.body as { data: { summary: { averageRating: number; totalReviews: number } } }).data
        .summary,
    ).toMatchObject({ averageRating: 4, totalReviews: 2 });

    // Customer B cannot delete Customer A's review -> 403
    await request(app.getHttpServer())
      .delete(`/api/v1/reviews/${revA.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // Admin CAN delete any review -> 200
    await request(app.getHttpServer())
      .delete(`/api/v1/reviews/${revA.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('toggles wishlist items and lists wishlisted products', async () => {
    const onRes = await request(app.getHttpServer())
      .post(`/api/v1/wishlist/${prodId}/toggle`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect((onRes.body as { data: { wishlisted: boolean } }).data.wishlisted).toBe(true);

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/wishlist')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect((listRes.body as { data: unknown[] }).data).toHaveLength(1);

    const offRes = await request(app.getHttpServer())
      .post(`/api/v1/wishlist/${prodId}/toggle`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect((offRes.body as { data: { wishlisted: boolean } }).data.wishlisted).toBe(false);
  });

  it('manages coupons (Admin CRUD, percent cap, minOrderAmount, maxDiscount) and validates discounts', async () => {
    // Customer blocked from creating coupon -> 403
    await request(app.getHttpServer())
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'HACK', discountType: DiscountType.PERCENT, discountValue: 50 })
      .expect(403);

    // Percent > 100 -> 400
    await request(app.getHttpServer())
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'TOO_HIGH', discountType: DiscountType.PERCENT, discountValue: 150 })
      .expect(400);

    // Create valid coupon WELCOME10 (10%, max 2,000,000, minOrder 5,000,000)
    await request(app.getHttpServer())
      .post('/api/v1/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'welcome10',
        discountType: DiscountType.PERCENT,
        discountValue: 10,
        minOrderAmount: 5000000,
        maxDiscount: 2000000,
      })
      .expect(201);

    // Below minOrderAmount -> 400
    await request(app.getHttpServer())
      .post('/api/v1/coupons/validate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'WELCOME10', subtotal: 1000000 })
      .expect(400);

    // Subtotal 30,000,000 -> 10% = 3,000,000 capped at maxDiscount 2,000,000 -> finalTotal 28,000,000
    const valRes = await request(app.getHttpServer())
      .post('/api/v1/coupons/validate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ code: 'WELCOME10', subtotal: 30000000 })
      .expect(200);
    expect(
      (valRes.body as { data: { discountAmount: string; finalTotal: string } }).data,
    ).toMatchObject({
      discountAmount: '2000000.00',
      finalTotal: '28000000.00',
    });
  });

  it('serves Admin Analytics KPIs and lets Admin deactivate user accounts while preventing self-lockout', async () => {
    // Customer blocked -> 403
    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(403);

    const analyticsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics?days=30')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (analyticsRes.body as { data: { kpis: { lowStockCount: number; newCustomers: number } } })
        .data.kpis,
    ).toMatchObject({ lowStockCount: 1, newCustomers: 2 });

    // Admin cannot deactivate self -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(400);

    // Admin deactivates customerA -> customerA's access token is immediately rejected (401)
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${customerAId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/users/profile')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(401);
  });
});
