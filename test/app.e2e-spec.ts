import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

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

describe('App, Response Envelope & GlobalExceptionFilter (e2e)', () => {
  let app: INestApplication<App>;
  let productFindMany: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    ensureTestEnv();
    productFindMany = vi.fn().mockResolvedValue([]);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        onModuleInit: vi.fn(),
        onModuleDestroy: vi.fn(),
        product: {
          findMany: productFindMany,
          count: vi.fn().mockResolvedValue(0),
        },
      })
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

  it('GET /api/v1 returns health check wrapped in standard success envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1').expect(200);
    expect(res.body).toEqual({
      statusCode: 200,
      message: 'Success',
      data: 'Hello World!',
      meta: null,
    });
  });

  it('returns structured 404 envelope for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);
    const body = res.body as Record<string, unknown>;
    expect(body.statusCode).toBe(404);
    expect(body.path).toBe('/does-not-exist');
    expect(typeof body.timestamp).toBe('string');
    expect(body.stack).toBeUndefined();
  });

  it('maps Prisma P2002 (unique constraint) to 409 Conflict with target field', async () => {
    productFindMany.mockImplementationOnce(() => {
      throw makePrismaError('P2002', 'Unique constraint failed', { target: ['sku'] });
    });

    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(409);
    const body = res.body as { statusCode: number; error: string; message: string };
    expect(body.statusCode).toBe(409);
    expect(body.error).toBe('Conflict');
    expect(body.message).toContain('Duplicate value for unique sku');
  });

  it('maps Prisma P2025 (record not found) to 404 Not Found', async () => {
    productFindMany.mockImplementationOnce(() => {
      throw makePrismaError('P2025', 'Record not found');
    });

    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(404);
    const body = res.body as { statusCode: number; error: string; message: string };
    expect(body.statusCode).toBe(404);
    expect(body.error).toBe('Not Found');
    expect(body.message).toContain('Requested record was not found');
  });

  it('maps Prisma P2003 (foreign key constraint) to 400 Bad Request', async () => {
    productFindMany.mockImplementationOnce(() => {
      throw makePrismaError('P2003', 'Foreign key constraint failed');
    });

    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(400);
    const body = res.body as { statusCode: number; error: string; message: string };
    expect(body.statusCode).toBe(400);
    expect(body.error).toBe('Bad Request');
    expect(body.message).toContain('Related record reference is invalid');
  });

  it('maps unknown Prisma error codes to 500 Database Error without leaking internals', async () => {
    productFindMany.mockImplementationOnce(() => {
      throw makePrismaError('P2099', 'Secret internal SQL details');
    });

    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(500);
    const body = res.body as { statusCode: number; error: string; message: string };
    expect(body.statusCode).toBe(500);
    expect(body.error).toBe('Database Error');
    expect(body.message).toBe('A database error occurred');
    expect(JSON.stringify(res.body)).not.toContain('Secret internal SQL details');
  });

  it('maps unexpected Error to 500 Internal Server Error without leaking message or stack', async () => {
    productFindMany.mockImplementationOnce(() => {
      throw new Error('SENSITIVE_CREDENTIAL_LEAK');
    });

    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(500);
    const body = res.body as { statusCode: number; message: string; stack?: unknown };
    expect(body.statusCode).toBe(500);
    expect(body.message).toBe('An unexpected error occurred');
    expect(body.stack).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('SENSITIVE_CREDENTIAL_LEAK');
  });
});
