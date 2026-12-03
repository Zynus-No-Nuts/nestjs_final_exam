import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma, Role } from '@prisma/client';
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

function ensureTestEnv(): void {
  process.env.NODE_ENV ??= 'test';
  process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/ecommerce_test?schema=public';
  process.env.JWT_ACCESS_SECRET ??= 'e2e-test-access-secret-key-min-32-chars-long';
  process.env.JWT_ACCESS_EXPIRES_IN ??= '15m';
  process.env.JWT_REFRESH_SECRET ??= 'e2e-test-refresh-secret-key-min-32-chars-long';
  process.env.JWT_REFRESH_EXPIRES_IN ??= '7d';
}

function makePrismaError(
  code: string,
  message: string,
  meta?: Record<string, unknown>,
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: '6.19.3',
    meta,
  });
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

describe('Categories & Products Catalog (e2e)', () => {
  let app: INestApplication<App>;
  let users: MemUser[];
  let categories: MemCategory[];
  let products: MemProduct[];
  let referencedProductIds: Set<string>;
  let ids: {
    rootCategoryId: string;
    smartphonesCategoryId: string;
    flagshipCategoryId: string;
    accessoriesCategoryId: string;
    activeProdId: string;
    flagshipProdId: string;
    accessoryProdId: string;
    outOfStockProdId: string;
    inactiveProdId: string;
  };

  beforeEach(async () => {
    ensureTestEnv();
    const now = new Date();
    const adminHash = await bcrypt.hash('Admin@123456', 4);

    ids = {
      rootCategoryId: randomUUID(),
      smartphonesCategoryId: randomUUID(),
      flagshipCategoryId: randomUUID(),
      accessoriesCategoryId: randomUUID(),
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
    categories = [
      {
        id: ids.rootCategoryId,
        name: 'Electronics',
        slug: 'electronics',
        description: 'All electronic devices',
        parentId: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.smartphonesCategoryId,
        name: 'Smartphones',
        slug: 'smartphones',
        description: 'Phones',
        parentId: ids.rootCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.flagshipCategoryId,
        name: 'Flagship Phones',
        slug: 'flagship-phones',
        description: 'Flagships',
        parentId: ids.smartphonesCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.accessoriesCategoryId,
        name: 'Accessories',
        slug: 'accessories',
        description: 'Chargers and cables',
        parentId: null,
        createdAt: now,
        updatedAt: now,
      },
    ];
    products = [
      {
        id: ids.activeProdId,
        name: 'iPhone 16 Pro',
        slug: 'iphone-16-pro',
        sku: 'SKU-IP16P',
        description: 'Active in-stock smartphone',
        price: new Prisma.Decimal('28990000.00'),
        stock: 5,
        images: ['https://images.unsplash.com/photo-1592750475338-74b7b21085ab'],
        isActive: true,
        categoryId: ids.smartphonesCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.flagshipProdId,
        name: 'Samsung Galaxy S25 Ultra',
        slug: 'samsung-galaxy-s25-ultra',
        sku: 'SKU-S25U',
        description: 'Titanium flagship phone with S-Pen',
        price: new Prisma.Decimal('32990000.00'),
        stock: 8,
        images: [],
        isActive: true,
        categoryId: ids.flagshipCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.accessoryProdId,
        name: 'Anker 65W GaN Charger',
        slug: 'anker-65w-gan-charger',
        sku: 'SKU-ANKER65',
        description: 'Compact USB-C fast charger',
        price: new Prisma.Decimal('890000.00'),
        stock: 20,
        images: [],
        isActive: true,
        categoryId: ids.accessoriesCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.outOfStockProdId,
        name: 'Sold Out Phone',
        slug: 'sold-out-phone',
        sku: 'SKU-SOLD-OUT',
        description: 'Out of stock product',
        price: new Prisma.Decimal('15000000.00'),
        stock: 0,
        images: [],
        isActive: true,
        categoryId: ids.smartphonesCategoryId,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: ids.inactiveProdId,
        name: 'Draft Hidden Phone',
        slug: 'draft-hidden-phone',
        sku: 'SKU-DRAFT',
        description: 'Inactive product',
        price: new Prisma.Decimal('19000000.00'),
        stock: 10,
        images: [],
        isActive: false,
        categoryId: ids.smartphonesCategoryId,
        createdAt: now,
        updatedAt: now,
      },
    ];
    referencedProductIds = new Set<string>();

    const formatCategory = (cat: MemCategory) => ({
      ...cat,
      parent: cat.parentId ? (categories.find((c) => c.id === cat.parentId) ?? null) : null,
      children: categories.filter((c) => c.parentId === cat.id),
      _count: {
        products: products.filter((p) => p.categoryId === cat.id).length,
        children: categories.filter((c) => c.parentId === cat.id).length,
      },
    });

    const formatProduct = (p: MemProduct) => ({
      ...p,
      category: categories.find((c) => c.id === p.categoryId) ?? null,
      _count: { orderItems: referencedProductIds.has(p.id) ? 1 : 0 },
    });

    const matchesProductWhere = (
      p: MemProduct,
      where?: {
        isActive?: boolean;
        stock?: { gt?: number; equals?: number };
        categoryId?: string | { in?: string[] };
        price?: { gte?: Prisma.Decimal; lte?: Prisma.Decimal };
        OR?: Array<{
          name?: { contains: string };
          description?: { contains: string };
          sku?: { contains: string };
        }>;
      },
    ) => {
      if (!where) return true;
      if (where.isActive !== undefined && p.isActive !== where.isActive) return false;
      if (where.stock?.gt !== undefined && !(p.stock > where.stock.gt)) return false;
      if (where.stock?.equals !== undefined && p.stock !== where.stock.equals) return false;
      if (where.categoryId !== undefined) {
        if (typeof where.categoryId === 'string' && p.categoryId !== where.categoryId) return false;
        if (
          typeof where.categoryId === 'object' &&
          where.categoryId.in &&
          !where.categoryId.in.includes(p.categoryId)
        ) {
          return false;
        }
      }
      if (where.price?.gte && p.price.comparedTo(where.price.gte) < 0) return false;
      if (where.price?.lte && p.price.comparedTo(where.price.lte) > 0) return false;
      if (where.OR?.length) {
        const hit = where.OR.some(
          (c) =>
            (c.name && p.name.toLowerCase().includes(c.name.contains.toLowerCase())) ||
            (c.description &&
              p.description?.toLowerCase().includes(c.description.contains.toLowerCase())) ||
            (c.sku && p.sku.toLowerCase().includes(c.sku.contains.toLowerCase())),
        );
        if (!hit) return false;
      }
      return true;
    };

    const mockPrisma = {
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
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
        update: ({ where, data }: { where: { id: string }; data: Partial<MemUser> }) => {
          const user = users.find((u) => u.id === where.id)!;
          Object.assign(user, data);
          return user;
        },
      },
      category: {
        findMany: ({ select }: { select?: Record<string, unknown> } = {}) =>
          categories
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((c) =>
              select
                ? pickSelect(c as unknown as Record<string, unknown>, select)
                : formatCategory(c),
            ),
        findUnique: ({
          where,
          select,
        }: {
          where: { id?: string };
          select?: Record<string, unknown>;
        }) => {
          const found = categories.find((c) => c.id === where.id);
          if (!found) return null;
          return select
            ? pickSelect(found as unknown as Record<string, unknown>, select)
            : formatCategory(found);
        },
        create: ({ data }: { data: Partial<MemCategory> }) => {
          if (categories.some((c) => c.slug === data.slug)) {
            throw makePrismaError('P2002', 'Unique slug', { target: ['slug'] });
          }
          const created: MemCategory = {
            id: randomUUID(),
            name: data.name!,
            slug: data.slug!,
            description: data.description ?? null,
            parentId: data.parentId ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          categories.push(created);
          return formatCategory(created);
        },
        update: ({ where, data }: { where: { id: string }; data: Partial<MemCategory> }) => {
          const cat = categories.find((c) => c.id === where.id)!;
          Object.assign(cat, data, { updatedAt: new Date() });
          return formatCategory(cat);
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = categories.findIndex((c) => c.id === where.id);
          return categories.splice(idx, 1)[0];
        },
      },
      product: {
        findMany: ({
          where,
          orderBy,
          skip = 0,
          take,
        }: {
          where?: Parameters<typeof matchesProductWhere>[1];
          orderBy?: Record<string, 'asc' | 'desc'>;
          skip?: number;
          take?: number;
        } = {}) => {
          const filtered = products.filter((p) => matchesProductWhere(p, where));
          if (orderBy) {
            const [[field, dir]] = Object.entries(orderBy);
            const factor = dir === 'asc' ? 1 : -1;
            filtered.sort((a, b) => {
              const av = (a as unknown as Record<string, unknown>)[field];
              const bv = (b as unknown as Record<string, unknown>)[field];
              if (av instanceof Prisma.Decimal && bv instanceof Prisma.Decimal) {
                return av.comparedTo(bv) * factor;
              }
              if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
              if (typeof av === 'string' && typeof bv === 'string') {
                return av.localeCompare(bv) * factor;
              }
              return 0;
            });
          }
          const sliced =
            take !== undefined ? filtered.slice(skip, skip + take) : filtered.slice(skip);
          return sliced.map(formatProduct);
        },
        count: ({ where }: { where?: Parameters<typeof matchesProductWhere>[1] } = {}) =>
          products.filter((p) => matchesProductWhere(p, where)).length,
        findUnique: ({ where }: { where: { id?: string; slug?: string } }) => {
          const found = products.find(
            (p) => (where.id && p.id === where.id) || (where.slug && p.slug === where.slug),
          );
          return found ? formatProduct(found) : null;
        },
        findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
          formatProduct(products.find((p) => p.id === where.id)!),
        create: ({ data }: { data: Partial<MemProduct> }) => {
          if (products.some((p) => p.sku === data.sku)) {
            throw makePrismaError('P2002', 'Unique sku', { target: ['sku'] });
          }
          if (products.some((p) => p.slug === data.slug)) {
            throw makePrismaError('P2002', 'Unique slug', { target: ['slug'] });
          }
          const created: MemProduct = {
            id: randomUUID(),
            name: data.name!,
            slug: data.slug!,
            sku: data.sku!,
            description: data.description ?? null,
            price:
              data.price instanceof Prisma.Decimal ? data.price : new Prisma.Decimal(data.price!),
            stock: data.stock ?? 0,
            images: data.images ?? [],
            isActive: data.isActive ?? true,
            categoryId: data.categoryId!,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          products.push(created);
          return formatProduct(created);
        },
        update: ({
          where,
          data,
        }: {
          where: { id: string };
          data: Omit<Partial<MemProduct>, 'stock'> & {
            stock?: number | { increment?: number; decrement?: number };
          };
        }) => {
          const prod = products.find((p) => p.id === where.id)!;
          const { stock, ...rest } = data;
          Object.assign(prod, rest, { updatedAt: new Date() });
          if (typeof stock === 'number') prod.stock = stock;
          else if (stock?.increment !== undefined) prod.stock += stock.increment;
          else if (stock?.decrement !== undefined) prod.stock -= stock.decrement;
          return formatProduct(prod);
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { id: string; stock?: { gte: number } };
          data: { stock: { decrement: number } };
        }) => {
          const prod = products.find((p) => p.id === where.id);
          if (!prod || (where.stock?.gte !== undefined && prod.stock < where.stock.gte)) {
            return { count: 0 };
          }
          prod.stock -= data.stock.decrement;
          return { count: 1 };
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = products.findIndex((p) => p.id === where.id);
          return products.splice(idx, 1)[0];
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
  });

  afterEach(async () => {
    await app.close();
  });

  async function loginAdmin(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123456' })
      .expect(200);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  async function registerCustomer(username: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username, email: `${username}@example.com`, password: '12345' })
      .expect(201);
    return (res.body as { data: { accessToken: string } }).data.accessToken;
  }

  it('lists flat/tree categories, prevents 3-level hierarchy cycles, enforces slug uniqueness, and guards deletion', async () => {
    const treeRes = await request(app.getHttpServer())
      .get('/api/v1/categories?tree=true')
      .expect(200);
    const roots = (
      treeRes.body as {
        data: Array<{
          id: string;
          children: Array<{ id: string; children: Array<{ id: string }> }>;
        }>;
      }
    ).data;
    expect(roots).toHaveLength(2);
    const electronics = roots.find((r) => r.id === ids.rootCategoryId)!;
    expect(electronics.children[0].id).toBe(ids.smartphonesCategoryId);
    expect(electronics.children[0].children[0].id).toBe(ids.flagshipCategoryId);

    const custToken = await registerCustomer('cat_cust');
    const adminToken = await loginAdmin();

    // Customer blocked -> 403
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ name: 'Tablets' })
      .expect(403);

    // Vietnamese slugification
    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Điện Thoại Đồng Hồ Thông Minh', parentId: ids.rootCategoryId })
      .expect(201);
    const created = (createdRes.body as { data: { id: string; slug: string } }).data;
    expect(created.slug).toBe('dien-thoai-dong-ho-thong-minh');

    // Duplicate slug -> 409
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Other', slug: 'dien-thoai-dong-ho-thong-minh' })
      .expect(409);

    // Self-parenting & 3-level cycle -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/categories/${ids.rootCategoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parentId: ids.rootCategoryId })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/v1/categories/${ids.rootCategoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parentId: ids.flagshipCategoryId })
      .expect(400);

    // Cannot delete category with products -> 400; empty category -> 200
    await request(app.getHttpServer())
      .delete(`/api/v1/categories/${ids.smartphonesCategoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    await request(app.getHttpServer())
      .delete(`/api/v1/categories/${created.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
  });

  it('enforces product visibility RBAC, search, descendant category filter, price range, sorting, and pagination', async () => {
    const custToken = await registerCustomer('prod_viewer');
    const adminToken = await loginAdmin();

    // Inactive hidden from Guest & Customer, visible to Admin
    const guestRes = await request(app.getHttpServer())
      .get('/api/v1/products?includeInactive=true')
      .expect(200);
    expect(
      (guestRes.body as { data: Array<{ id: string }> }).data.some(
        (p) => p.id === ids.inactiveProdId,
      ),
    ).toBe(false);

    const custRes = await request(app.getHttpServer())
      .get('/api/v1/products?includeInactive=true')
      .set('Authorization', `Bearer ${custToken}`)
      .expect(200);
    expect(
      (custRes.body as { data: Array<{ id: string }> }).data.some(
        (p) => p.id === ids.inactiveProdId,
      ),
    ).toBe(false);

    const adminRes = await request(app.getHttpServer())
      .get('/api/v1/products?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      (adminRes.body as { data: Array<{ id: string }> }).data.some(
        (p) => p.id === ids.inactiveProdId,
      ),
    ).toBe(true);

    // Search by SKU & descendant category filter
    const skuRes = await request(app.getHttpServer())
      .get('/api/v1/products?search=sku-anker65')
      .expect(200);
    expect((skuRes.body as { data: Array<{ id: string }> }).data[0].id).toBe(ids.accessoryProdId);

    const catRes = await request(app.getHttpServer())
      .get(`/api/v1/products?categoryId=${ids.rootCategoryId}`)
      .expect(200);
    const catIds = (catRes.body as { data: Array<{ id: string }> }).data.map((p) => p.id);
    expect(catIds).toContain(ids.activeProdId);
    expect(catIds).toContain(ids.flagshipProdId);
    expect(catIds).not.toContain(ids.accessoryProdId);

    // Price range & minPrice > maxPrice -> 400
    await request(app.getHttpServer())
      .get('/api/v1/products?minPrice=50000000&maxPrice=1000000')
      .expect(400);

    // Sort by price asc & pagination
    const sortRes = await request(app.getHttpServer())
      .get('/api/v1/products?sortBy=price&sortOrder=asc&page=1&limit=2')
      .expect(200);
    const sortBody = sortRes.body as {
      data: Array<{ price: string }>;
      meta: { total: number; totalPages: number };
    };
    expect(sortBody.data).toHaveLength(2);
    expect(Number(sortBody.data[0].price)).toBeLessThanOrEqual(Number(sortBody.data[1].price));
    expect(sortBody.meta.total).toBe(4);
    expect(sortBody.meta.totalPages).toBe(2);
  });

  it('enforces Admin product CRUD, SKU uniqueness, stock delta bounds, and order-reference delete guard', async () => {
    const adminToken = await loginAdmin();

    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Tai nghe Không Dây Pro',
        sku: '  sku-earbuds-pro  ',
        price: 2490000.5,
        stock: 10,
        images: ['https://cdn.example.com/earbuds.jpg'],
        categoryId: ids.accessoriesCategoryId,
      })
      .expect(201);
    const created = (createdRes.body as { data: { id: string; sku: string; slug: string } }).data;
    expect(created.sku).toBe('SKU-EARBUDS-PRO');
    expect(created.slug).toBe('tai-nghe-khong-day-pro');

    // Duplicate SKU -> 409
    await request(app.getHttpServer())
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Other',
        sku: 'SKU-EARBUDS-PRO',
        price: 100000,
        stock: 1,
        categoryId: ids.accessoriesCategoryId,
      })
      .expect(409);

    // Stock mutations: empty -> 400, both -> 400, absolute -> 15, delta +5 -> 20, delta -25 -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/products/${created.id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/v1/products/${created.id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: 10, delta: 5 })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/v1/products/${created.id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: 15 })
      .expect(200);
    const incRes = await request(app.getHttpServer())
      .patch(`/api/v1/products/${created.id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ delta: 5 })
      .expect(200);
    expect((incRes.body as { data: { stock: number } }).data.stock).toBe(20);
    await request(app.getHttpServer())
      .patch(`/api/v1/products/${created.id}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ delta: -25 })
      .expect(400);

    // Delete unreferenced succeeds; delete referenced by order -> 400
    await request(app.getHttpServer())
      .delete(`/api/v1/products/${created.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    referencedProductIds.add(ids.activeProdId);
    await request(app.getHttpServer())
      .delete(`/api/v1/products/${ids.activeProdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});
