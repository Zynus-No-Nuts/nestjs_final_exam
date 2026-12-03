import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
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

describe('Users, Profile, Addresses & IDOR Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let users: MemUser[];
  let addresses: MemAddress[];

  beforeEach(async () => {
    ensureTestEnv();
    let tick = 0;
    const nextDate = () => new Date(1_767_225_600_000 + ++tick * 1000);
    const adminHash = await bcrypt.hash('Admin@123456', 4);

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
        createdAt: nextDate(),
        updatedAt: nextDate(),
      },
    ];
    addresses = [];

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
          select?: Record<string, unknown>;
        }) => {
          const found = users.find((u) =>
            where.OR?.some(
              (c) => (c.username && u.username === c.username) || (c.email && u.email === c.email),
            ),
          );
          return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
        },
        findUnique: ({
          where,
          select,
        }: {
          where: { id?: string; username?: string; email?: string };
          select?: Record<string, unknown>;
        }) => {
          const found = users.find(
            (u) =>
              (where.id && u.id === where.id) ||
              (where.username && u.username === where.username) ||
              (where.email && u.email === where.email),
          );
          return found ? pickSelect(found as unknown as Record<string, unknown>, select) : null;
        },
        findMany: ({
          select,
          skip = 0,
          take,
        }: {
          select?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) => {
          const sorted = [...users].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          const sliced = take !== undefined ? sorted.slice(skip, skip + take) : sorted.slice(skip);
          return sliced.map((u) => pickSelect(u as unknown as Record<string, unknown>, select));
        },
        count: () => users.length,
        create: ({
          data,
          select,
        }: {
          data: Partial<MemUser>;
          select?: Record<string, unknown>;
        }) => {
          const now = nextDate();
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
            createdAt: now,
            updatedAt: now,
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
          const user = users.find((u) => u.id === where.id)!;
          Object.assign(user, data, { updatedAt: nextDate() });
          return pickSelect(user as unknown as Record<string, unknown>, select);
        },
      },
      address: {
        count: ({ where }: { where: { userId: string } }) =>
          addresses.filter((a) => a.userId === where.userId).length,
        findMany: ({ where }: { where: { userId: string } }) =>
          addresses
            .filter((a) => a.userId === where.userId)
            .sort(
              (a, b) =>
                Number(b.isDefault) - Number(a.isDefault) ||
                b.createdAt.getTime() - a.createdAt.getTime(),
            ),
        findFirst: ({ where }: { where: { id?: string; userId: string } }) =>
          addresses.find((a) => a.userId === where.userId && (!where.id || a.id === where.id)) ??
          null,
        update: ({ where, data }: { where: { id: string }; data: Partial<MemAddress> }) => {
          const addr = addresses.find((a) => a.id === where.id)!;
          Object.assign(addr, data, { updatedAt: nextDate() });
          return { ...addr };
        },
        updateMany: ({
          where,
          data,
        }: {
          where: { userId: string; isDefault?: boolean; id?: { not?: string } };
          data: Partial<MemAddress>;
        }) => {
          let count = 0;
          for (const a of addresses) {
            if (a.userId !== where.userId) continue;
            if (where.isDefault !== undefined && a.isDefault !== where.isDefault) continue;
            if (where.id?.not && a.id === where.id.not) continue;
            Object.assign(a, data, { updatedAt: nextDate() });
            count++;
          }
          return { count };
        },
        create: ({ data }: { data: Partial<MemAddress> }) => {
          const now = nextDate();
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
            createdAt: now,
            updatedAt: now,
          };
          addresses.push(created);
          return { ...created };
        },
        delete: ({ where }: { where: { id: string } }) => {
          const idx = addresses.findIndex((a) => a.id === where.id);
          return addresses.splice(idx, 1)[0];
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

  async function register(username: string, email: string, password = '12345', phone?: string) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username, email, password, ...(phone ? { phone } : {}) })
      .expect(201);
    return (res.body as { data: { accessToken: string; refreshToken: string } }).data;
  }

  it('retrieves/updates profile, clears phone with empty string, validates avatarUrl, and blocks mass assignment', async () => {
    const session = await register('profile_user', 'profile@example.com', '12345', '0901112222');

    const getRes = await request(app.getHttpServer())
      .get('/api/v1/users/profile')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    const getProfile = (getRes.body as { data: Record<string, unknown> }).data;
    expect(getProfile.phone).toBe('0901112222');
    expect(getProfile.password).toBeUndefined();
    expect(getProfile.refreshTokenHash).toBeUndefined();

    const patchRes = await request(app.getHttpServer())
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({
        fullName: '  Tran Thi B  ',
        phone: '   ',
        avatarUrl: 'https://cdn.example.com/avatar.png',
      })
      .expect(200);
    expect((patchRes.body as { data: Record<string, unknown> }).data).toMatchObject({
      fullName: 'Tran Thi B',
      phone: null,
      avatarUrl: 'https://cdn.example.com/avatar.png',
    });

    await request(app.getHttpServer())
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ avatarUrl: 'not-a-url' })
      .expect(400);

    for (const forbidden of [
      { role: 'ADMIN' },
      { email: 'hack@example.com' },
      { isActive: false },
    ]) {
      await request(app.getHttpServer())
        .patch('/api/v1/users/profile')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .send(forbidden)
        .expect(400);
    }
  });

  it('enforces password change rules and revokes refresh token upon change', async () => {
    const session = await register('pw_user', 'pw_user@example.com', 'oldpassword');

    // Wrong current password -> 400 (NOT 401)
    await request(app.getHttpServer())
      .patch('/api/v1/users/profile/password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: 'wrongpassword', newPassword: 'newpassword' })
      .expect(400);

    // Same password -> 400
    await request(app.getHttpServer())
      .patch('/api/v1/users/profile/password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: 'oldpassword', newPassword: 'oldpassword' })
      .expect(400);

    // Valid change -> 200
    await request(app.getHttpServer())
      .patch('/api/v1/users/profile/password')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .send({ currentPassword: 'oldpassword', newPassword: 'newpassword' })
      .expect(200);

    // Refresh token revoked -> 403
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Authorization', `Bearer ${session.refreshToken}`)
      .expect(403);

    // Old password fails (401), new password succeeds (200)
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'pw_user', password: 'oldpassword' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'pw_user', password: 'newpassword' })
      .expect(200);
  });

  it('maintains single default address invariant, ordering, UUID validation, and IDOR isolation', async () => {
    const userA = await register('addr_a', 'addr_a@example.com');
    const userB = await register('addr_b', 'addr_b@example.com');

    // First address auto-default
    const a1Res = await request(app.getHttpServer())
      .post('/api/v1/users/addresses')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        recipientName: 'User A',
        phone: '0901234567',
        street: '123 Le Loi',
        district: 'District 1',
        city: 'Ho Chi Minh City',
      })
      .expect(201);
    const addr1 = (a1Res.body as { data: { id: string; isDefault: boolean } }).data;
    expect(addr1.isDefault).toBe(true);

    // Second address -> non-default; promoting it demotes addr1
    const a2Res = await request(app.getHttpServer())
      .post('/api/v1/users/addresses')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({
        recipientName: 'User A Office',
        phone: '0907654321',
        street: '456 Nguyen Hue',
        district: 'District 1',
        city: 'Ho Chi Minh City',
      })
      .expect(201);
    const addr2 = (a2Res.body as { data: { id: string; isDefault: boolean } }).data;
    expect(addr2.isDefault).toBe(false);

    await request(app.getHttpServer())
      .patch(`/api/v1/users/addresses/${addr2.id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ isDefault: true })
      .expect(200);

    const listA = await request(app.getHttpServer())
      .get('/api/v1/users/addresses')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);
    const itemsA = (listA.body as { data: Array<{ id: string; isDefault: boolean }> }).data;
    expect(itemsA[0]).toMatchObject({ id: addr2.id, isDefault: true });
    expect(itemsA[1]).toMatchObject({ id: addr1.id, isDefault: false });

    // Invalid UUID -> 400
    await request(app.getHttpServer())
      .patch('/api/v1/users/addresses/not-a-uuid')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .send({ city: 'Hanoi' })
      .expect(400);

    // IDOR: User B cannot see, update, or delete User A's addresses
    const listB = await request(app.getHttpServer())
      .get('/api/v1/users/addresses')
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(200);
    expect((listB.body as { data: unknown[] }).data).toHaveLength(0);

    await request(app.getHttpServer())
      .patch(`/api/v1/users/addresses/${addr1.id}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .send({ recipientName: 'Hacked' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/users/addresses/${addr1.id}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(404);
  });

  it('enforces Admin RBAC and pagination clamping on GET /api/v1/users', async () => {
    await request(app.getHttpServer()).get('/api/v1/users').expect(401);

    const cust = await register('cust_dir', 'cust_dir@example.com');
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${cust.accessToken}`)
      .expect(403);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123456' })
      .expect(200);
    const adminToken = (adminLogin.body as { data: { accessToken: string } }).data.accessToken;

    await request(app.getHttpServer())
      .get('/api/v1/users?page=abc')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    const clamped = await request(app.getHttpServer())
      .get('/api/v1/users?page=0&limit=500')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const body = clamped.body as {
      data: Array<Record<string, unknown>>;
      meta: { page: number; limit: number; total: number };
    };
    expect(body.meta.page).toBe(1);
    expect(body.meta.limit).toBe(100);
    expect(body.meta.total).toBe(2);
    expect(
      body.data.every((u) => u.password === undefined && u.refreshTokenHash === undefined),
    ).toBe(true);
  });
});
