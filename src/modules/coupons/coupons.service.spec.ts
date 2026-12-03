import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DiscountType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CouponsService } from './coupons.service.js';

describe('CouponsService', () => {
  let service: CouponsService;
  let prisma: {
    coupon: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      coupon: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new CouponsService(prisma as unknown as PrismaService);
  });

  it('rejects PERCENT > 100 on create and update, and 404 on missing update/remove', async () => {
    await expect(
      service.create({ code: 'BAD', discountType: DiscountType.PERCENT, discountValue: 101 }),
    ).rejects.toThrow(BadRequestException);

    prisma.coupon.findUnique.mockResolvedValueOnce(null);
    await expect(service.update('missing', { discountValue: 20 })).rejects.toThrow(
      NotFoundException,
    );

    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c1',
      discountType: DiscountType.PERCENT,
      discountValue: new Prisma.Decimal(10),
    });
    await expect(service.update('c1', { discountValue: 120 })).rejects.toThrow(BadRequestException);

    prisma.coupon.findUnique.mockResolvedValueOnce(null);
    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
  });

  it('rejects inactive, expired, exhausted, and below-minOrderAmount coupons', async () => {
    prisma.coupon.findUnique.mockResolvedValueOnce(null);
    await expect(service.validateAndCompute('NONE', new Prisma.Decimal(1000))).rejects.toThrow(
      BadRequestException,
    );

    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c1',
      code: 'OLD',
      isActive: true,
      expiresAt: new Date(Date.now() - 10000),
      usageLimit: null,
      usedCount: 0,
      minOrderAmount: new Prisma.Decimal(0),
    });
    await expect(service.validateAndCompute('OLD', new Prisma.Decimal(1000))).rejects.toThrow(
      'hết hạn',
    );

    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c1',
      code: 'MAXED',
      isActive: true,
      expiresAt: null,
      usageLimit: 5,
      usedCount: 5,
      minOrderAmount: new Prisma.Decimal(0),
    });
    await expect(service.validateAndCompute('MAXED', new Prisma.Decimal(1000))).rejects.toThrow(
      'hết lượt',
    );

    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c1',
      code: 'MIN5M',
      isActive: true,
      expiresAt: null,
      usageLimit: null,
      usedCount: 0,
      minOrderAmount: new Prisma.Decimal(5000000),
    });
    await expect(service.validateAndCompute('MIN5M', new Prisma.Decimal(1000000))).rejects.toThrow(
      'tối thiểu',
    );
  });

  it('caps PERCENT discount by maxDiscount and caps FIXED discount by subtotal (never negative)', async () => {
    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c1',
      code: 'PCT10',
      discountType: DiscountType.PERCENT,
      discountValue: new Prisma.Decimal(10),
      minOrderAmount: new Prisma.Decimal(0),
      maxDiscount: new Prisma.Decimal(1500000),
      usageLimit: 100,
      usedCount: 1,
      expiresAt: null,
      isActive: true,
    });
    const pctRes = await service.validateAndCompute('pct10', new Prisma.Decimal('30000000.00'));
    expect(pctRes.discountAmount.toFixed(2)).toBe('1500000.00');
    expect(pctRes.finalTotal.toFixed(2)).toBe('28500000.00');

    prisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'c2',
      code: 'BIGFIX',
      discountType: DiscountType.FIXED,
      discountValue: new Prisma.Decimal(500000),
      minOrderAmount: new Prisma.Decimal(0),
      maxDiscount: null,
      usageLimit: null,
      usedCount: 0,
      expiresAt: null,
      isActive: true,
    });
    const fixRes = await service.validateAndCompute('BIGFIX', new Prisma.Decimal('200000.00'));
    expect(fixRes.discountAmount.toFixed(2)).toBe('200000.00');
    expect(fixRes.finalTotal.toFixed(2)).toBe('0.00');
  });
});
