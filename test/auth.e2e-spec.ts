import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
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

describe('Auth & JWT Security (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let configService: ConfigService;
  let users: MemUser[];
  let carts: Array<{ id: string; userId: string }>;

  beforeEach(async () => {
    ensureTestEnv();
    const now = new Date();
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    const disabledHash = await bcrypt.hash('Disabled@123', 4);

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
      {
        id: randomUUID(),
        username: 'disabled_user',
        email: 'disabled@ecommerce.local',
        password: disabledHash,
        fullName: 'Disabled Account',
        phone: null,
        avatarUrl: null,
        role: Role.CUSTOMER,
        refreshTokenHash: null,
        isActive: false,
        createdAt: now,
        updatedAt: now,
      },
    ];
    carts = [];

    const mockPrisma = {
      onModuleInit: vi.fn(),
      onModuleDestroy: vi.fn(),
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
            phone: data.phone ?? null,
            avatarUrl: data.avatarUrl ?? null,
            role: data.role ?? Role.CUSTOMER,
            refreshTokenHash: null,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          users.push(created);
          if (data.cart) carts.push({ id: randomUUID(), userId: created.id });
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

    jwtService = moduleFixture.get(JwtService);
    configService = moduleFixture.get(ConfigService);
  });

  afterEach(async () => {
    await app.close();
  });

  async function register(payload: {
    username: string;
    email: string;
    password: string;
    phone?: string;
  }) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send(payload)
      .expect(201);
    return (
      res.body as {
        data: {
          user: { id: string; username: string; email: string; fullName: string; role: Role };
          accessToken: string;
          refreshToken: string;
        };
      }
    ).data;
  }

  describe('POST /api/v1/auth/register', () => {
    it('registers a customer with normalized username/email, auto-generated fullName, cart, and no secret leak', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          username: '  Nguyen.Van_A01  ',
          email: '  Nguyen.VanA@Example.COM  ',
          password: '12345',
          phone: '  0901234567  ',
        })
        .expect(201);

      const body = res.body as {
        statusCode: number;
        message: string;
        data: {
          user: Record<string, unknown>;
          accessToken: string;
          refreshToken: string;
        };
      };
      expect(body.statusCode).toBe(201);
      expect(body.message).toBe('Registration successful');
      expect(body.data.user.username).toBe('nguyen.van_a01');
      expect(body.data.user.email).toBe('nguyen.vana@example.com');
      expect(body.data.user.fullName).toMatch(/^user_[a-f0-9]{6}$/);
      expect(body.data.user.phone).toBe('0901234567');
      expect(body.data.user.role).toBe(Role.CUSTOMER);
      expect(body.data.user.password).toBeUndefined();
      expect(body.data.user.refreshTokenHash).toBeUndefined();
      expect(body.data.accessToken).not.toBe(body.data.refreshToken);

      expect(carts.some((c) => c.userId === body.data.user.id)).toBe(true);
      const stored = users.find((u) => u.id === body.data.user.id)!;
      expect(stored.password).not.toBe('12345');
      expect(stored.refreshTokenHash).toBeTruthy();
    });

    it('accepts exact boundary lengths: 3/30-char usernames and 5/64-char passwords', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'abc', email: 'min@example.com', password: '12345' })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'a'.repeat(30), email: 'max@example.com', password: 'p'.repeat(64) })
        .expect(201);
    });

    it('rejects invalid usernames, emails, password lengths, phone length, and mass assignment', async () => {
      for (const username of ['ab', 'a'.repeat(31), 'user name', 'nguyễna', 'user@name']) {
        await request(app.getHttpServer())
          .post('/api/v1/auth/register')
          .send({ username, email: 'valid@example.com', password: '12345' })
          .expect(400);
      }

      for (const email of ['abc@gmail', 'not-an-email', 'a b@gmail.com', '']) {
        await request(app.getHttpServer())
          .post('/api/v1/auth/register')
          .send({ username: 'validuser', email, password: '12345' })
          .expect(400);
      }

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'validuser', email: 'u1@example.com', password: '1234' })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'validuser', email: 'u1@example.com', password: 'a'.repeat(65) })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          username: 'validuser',
          email: 'u1@example.com',
          password: '12345',
          phone: '0'.repeat(21),
        })
        .expect(400);

      for (const extra of [{ role: Role.ADMIN }, { isActive: false }, { id: randomUUID() }]) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/auth/register')
          .send({ username: 'massassign', email: 'mass@example.com', password: '12345', ...extra })
          .expect(400);
        expect((res.body as { message: string }).message).toBe('Validation failed');
      }
    });

    it('returns 409 Conflict on duplicate username or email (case-insensitive)', async () => {
      await register({ username: 'dupuser', email: 'dup@example.com', password: '12345' });

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'DUPUSER', email: 'other@example.com', password: '12345' })
        .expect(409);

      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ username: 'otheruser', email: 'DUP@EXAMPLE.COM', password: '12345' })
        .expect(409);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('authenticates case-insensitively, rejects wrong credentials (401) and disabled accounts (403)', async () => {
      await register({
        username: 'login_tester',
        email: 'login_tester@example.com',
        password: 'secret123',
      });

      const okRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: '  LOGIN_TESTER  ', password: 'secret123' })
        .expect(200);
      expect(
        (okRes.body as { data: { user: { password?: unknown } } }).data.user.password,
      ).toBeUndefined();

      // Login using email also succeeds
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: '  LOGIN_TESTER@EXAMPLE.COM  ', password: 'secret123' })
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'ghost_user', password: '12345' })
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'admin', password: 'wrongpassword' })
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ username: 'disabled_user', password: 'Disabled@123' })
        .expect(403);
    });
  });

  describe('JWT Security, Rotation, Replay Protection & Logout', () => {
    it('rejects missing, malformed, wrong-secret, expired, refresh-as-access, and deactivated-user tokens', async () => {
      const session = await register({
        username: 'jwt_user',
        email: 'jwt_user@example.com',
        password: '12345',
      });

      await request(app.getHttpServer()).get('/api/v1/users/profile').expect(401);
      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', 'Bearer not.a.valid.jwt')
        .expect(401);

      const forged = await jwtService.signAsync(
        { sub: session.user.id, email: session.user.email, role: Role.ADMIN },
        { secret: 'wrong-secret-key-1234567890-abcdef', expiresIn: '15m' },
      );
      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);

      const expired = await jwtService.signAsync(
        { sub: session.user.id, email: session.user.email, role: Role.CUSTOMER },
        { secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: '-10s' },
      );
      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', `Bearer ${expired}`)
        .expect(401);

      // Refresh token cannot be used as access token
      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', `Bearer ${session.refreshToken}`)
        .expect(401);

      // Valid while active, rejected immediately after deactivation
      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .expect(200);

      users.find((u) => u.id === session.user.id)!.isActive = false;

      await request(app.getHttpServer())
        .get('/api/v1/users/profile')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .expect(401);
    });

    it('rotates refresh tokens, blocks replay of old token, blocks access-as-refresh, and revokes on logout', async () => {
      const session = await register({
        username: 'rotator',
        email: 'rotator@example.com',
        password: '12345',
      });

      await request(app.getHttpServer()).post('/api/v1/auth/refresh').expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${session.accessToken}`)
        .expect(401);

      const firstRefresh = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${session.refreshToken}`)
        .expect(200);
      const rotated = (firstRefresh.body as { data: { accessToken: string; refreshToken: string } })
        .data;
      expect(rotated.refreshToken).not.toBe(session.refreshToken);

      // Replay old refresh token -> 403
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${session.refreshToken}`)
        .expect(403);

      // Logout revokes current refresh token (and double logout is idempotent)
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${rotated.accessToken}`)
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${rotated.accessToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Authorization', `Bearer ${rotated.refreshToken}`)
        .expect(403);
    });
  });
});
