import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { TransformResponseInterceptor } from './transform-response.interceptor.js';

function createMockContext(statusCode = 200): ExecutionContext {
  return {
    switchToHttp: () => ({
      getResponse: () => ({ statusCode }),
    }),
    getHandler: () => vi.fn(),
    getClass: () => class Dummy {},
  } as unknown as ExecutionContext;
}

describe('TransformResponseInterceptor', () => {
  it('wraps plain data with default message and null meta', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const interceptor = new TransformResponseInterceptor(reflector);
    const next: CallHandler = { handle: () => of({ id: '1' }) };

    const result = await firstValueFrom(interceptor.intercept(createMockContext(201), next));
    expect(result).toEqual({
      statusCode: 201,
      message: 'Success',
      data: { id: '1' },
      meta: null,
    });
  });

  it('uses custom @ResponseMessage and converts undefined payload to null', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue('Custom Message'),
    } as unknown as Reflector;
    const interceptor = new TransformResponseInterceptor(reflector);
    const next: CallHandler = { handle: () => of(undefined) };

    const result = await firstValueFrom(interceptor.intercept(createMockContext(200), next));
    expect(result).toEqual({
      statusCode: 200,
      message: 'Custom Message',
      data: null,
      meta: null,
    });
  });

  it('preserves paginated { data, meta } structure without double-wrapping', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue('List retrieved'),
    } as unknown as Reflector;
    const interceptor = new TransformResponseInterceptor(reflector);
    const next: CallHandler = {
      handle: () =>
        of({ data: [{ id: 1 }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } }),
    };

    const result = await firstValueFrom(interceptor.intercept(createMockContext(200), next));
    expect(result).toEqual({
      statusCode: 200,
      message: 'List retrieved',
      data: [{ id: 1 }],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });
});
