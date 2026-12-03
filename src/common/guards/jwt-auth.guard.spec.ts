import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard.js';

describe('JwtAuthGuard & OptionalJwtAuthGuard', () => {
  const mockContext = {
    getHandler: () => vi.fn(),
    getClass: () => class Dummy {},
  } as unknown as ExecutionContext;

  it('allows immediate access when @Public() metadata is true', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(true) } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);

    expect(guard.canActivate(mockContext)).toBe(true);
  });

  it('OptionalJwtAuthGuard returns user when present and null when missing or errored', () => {
    const guard = new OptionalJwtAuthGuard();
    expect(guard.handleRequest(null, { id: 'u1' })).toEqual({ id: 'u1' });
    expect(guard.handleRequest(new Error('invalid'), null)).toBeNull();
    expect(guard.handleRequest(null, undefined)).toBeNull();
  });
});
