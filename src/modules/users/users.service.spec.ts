import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let txMock: {
    address: {
      updateMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    address: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    txMock = {
      address: {
        updateMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
    };
    prisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      address: {
        findMany: vi.fn(),
        count: vi.fn(),
        findFirst: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('throws NotFoundException when getProfile user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.getProfile('missing')).rejects.toThrow(NotFoundException);
  });

  it('updates profile, trims whitespace, and converts empty phone string to null', async () => {
    prisma.user.update.mockResolvedValue({ id: 'u1', fullName: 'Nguyen B', phone: null });
    const res = await service.updateProfile('u1', { fullName: '  Nguyen B  ', phone: '   ' });
    expect(res.phone).toBeNull();
    const updateArg = prisma.user.update.mock.calls[0][0] as {
      data: { fullName: string; phone: string | null };
    };
    expect(updateArg.data).toMatchObject({ fullName: 'Nguyen B', phone: null });
  });

  it('enforces changePassword checks (404, wrong current 400, identical 400, success revokes refreshTokenHash)', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.changePassword('u1', { currentPassword: '12345', newPassword: '54321' }),
    ).rejects.toThrow(NotFoundException);

    const hash = await bcrypt.hash('12345', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', password: hash });

    await expect(
      service.changePassword('u1', { currentPassword: 'wrong', newPassword: '54321' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.changePassword('u1', { currentPassword: '12345', newPassword: '12345' }),
    ).rejects.toThrow(BadRequestException);

    prisma.user.update.mockResolvedValue({});
    const ok = await service.changePassword('u1', {
      currentPassword: '12345',
      newPassword: '54321',
    });
    expect(ok).toEqual({ changed: true });
    const pwUpdateArg = prisma.user.update.mock.calls[0][0] as {
      data: { refreshTokenHash: string | null };
    };
    expect(pwUpdateArg.data.refreshTokenHash).toBeNull();
  });

  it('auto-marks first address as default, demotes previous default on promotion, and rejects missing address on update/delete', async () => {
    prisma.address.count.mockResolvedValue(0);
    txMock.address.create.mockResolvedValue({ id: 'a1', isDefault: true });
    await service.createAddress('u1', {
      recipientName: 'A',
      phone: '0901234567',
      street: '123 St',
      district: 'D1',
      city: 'HCM',
    });
    expect(txMock.address.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', isDefault: true },
      data: { isDefault: false },
    });

    prisma.address.findFirst.mockResolvedValueOnce(null);
    await expect(service.updateAddress('u1', 'a-missing', { city: 'HN' })).rejects.toThrow(
      NotFoundException,
    );

    prisma.address.findFirst.mockResolvedValueOnce({ id: 'a2', userId: 'u1' });
    txMock.address.update.mockResolvedValue({ id: 'a2', isDefault: true });
    await service.updateAddress('u1', 'a2', { isDefault: true });
    expect(txMock.address.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', isDefault: true, id: { not: 'a2' } },
      data: { isDefault: false },
    });

    prisma.address.findFirst.mockResolvedValueOnce(null);
    await expect(service.deleteAddress('u1', 'a-missing')).rejects.toThrow(NotFoundException);

    prisma.address.findFirst.mockResolvedValueOnce({ id: 'a2', userId: 'u1' });
    prisma.address.delete.mockResolvedValue({});
    expect(await service.deleteAddress('u1', 'a2')).toEqual({ deleted: true, id: 'a2' });
  });

  it('clamps pagination bounds in findAllUsers and enforces updateUserStatus self-lockout & revocation', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(150);
    const pageRes = await service.findAllUsers(-5, 999);
    expect(pageRes.meta).toEqual({ page: 1, limit: 100, total: 150, totalPages: 2 });

    await expect(service.updateUserStatus('admin-1', 'admin-1', false)).rejects.toThrow(
      BadRequestException,
    );

    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.updateUserStatus('admin-1', 'u-missing', false)).rejects.toThrow(
      NotFoundException,
    );

    prisma.user.findUnique.mockResolvedValueOnce({ id: 'u2' });
    prisma.user.update.mockResolvedValue({ id: 'u2', isActive: false });
    await service.updateUserStatus('admin-1', 'u2', false);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { isActive: false, refreshTokenHash: null },
      }),
    );
  });
});
