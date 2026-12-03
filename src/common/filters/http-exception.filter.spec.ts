import { ArgumentsHost, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GlobalExceptionFilter } from './http-exception.filter.js';

function createMockHost(url = '/api/v1/test') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

function prismaError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError(`Prisma ${code}`, {
    code,
    clientVersion: '6.19.3',
    meta,
  });
}

describe('GlobalExceptionFilter', () => {
  const filter = new GlobalExceptionFilter();

  it('handles HttpException with string response', () => {
    const { host, status, json } = createMockHost('/api/v1/string-err');
    filter.catch(new HttpException('Custom string error', HttpStatus.FORBIDDEN), host);

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        message: 'Custom string error',
        path: '/api/v1/string-err',
      }),
    );
  });

  it('handles ValidationPipe array errors under errors[] with message "Validation failed"', () => {
    const { host, status, json } = createMockHost('/api/v1/auth/register');
    filter.catch(
      new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: ['email must be valid', 'password is too short'],
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        errors: ['email must be valid', 'password is too short'],
      }),
    );
  });

  it('maps Prisma P2002 (array and non-array target), P2025, P2003, and unknown codes', () => {
    const c1 = createMockHost();
    filter.catch(prismaError('P2002', { target: ['email', 'username'] }), c1.host);
    expect(c1.status).toHaveBeenCalledWith(409);
    expect(c1.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Duplicate value for unique email, username' }),
    );

    const c2 = createMockHost();
    filter.catch(prismaError('P2002'), c2.host);
    expect(c2.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Duplicate value for unique field' }),
    );

    const c3 = createMockHost();
    filter.catch(prismaError('P2025'), c3.host);
    expect(c3.status).toHaveBeenCalledWith(404);

    const c4 = createMockHost();
    filter.catch(prismaError('P2003'), c4.host);
    expect(c4.status).toHaveBeenCalledWith(400);

    const c5 = createMockHost();
    filter.catch(prismaError('P9999'), c5.host);
    expect(c5.status).toHaveBeenCalledWith(500);
    expect(c5.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Database Error', message: 'A database error occurred' }),
    );
  });

  it('handles generic Error and non-Error unknown throws without leaking internals', () => {
    const c1 = createMockHost();
    filter.catch(new Error('DB_PASSWORD_LEAK'), c1.host);
    expect(c1.status).toHaveBeenCalledWith(500);
    expect(c1.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'An unexpected error occurred' }),
    );

    const c2 = createMockHost();
    filter.catch('raw string throw', c2.host);
    expect(c2.status).toHaveBeenCalledWith(500);
  });
});
