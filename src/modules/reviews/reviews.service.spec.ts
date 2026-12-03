import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ReviewsService } from './reviews.service.js';

describe('ReviewsService', () => {
  let service: ReviewsService;
  let prisma: {
    product: { findUnique: ReturnType<typeof vi.fn> };
    review: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    order: { findFirst: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    prisma = {
      product: { findUnique: vi.fn() },
      review: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        upsert: vi.fn(),
        delete: vi.fn(),
      },
      order: { findFirst: vi.fn() },
    };
    service = new ReviewsService(prisma as unknown as PrismaService);
  });

  it('computes accurate rating distribution and averageRating (including 0 when empty)', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);
    await expect(service.findByProduct('missing')).rejects.toThrow(NotFoundException);

    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.review.findMany.mockResolvedValueOnce([]);
    const empty = await service.findByProduct('p1');
    expect(empty.summary).toEqual({
      averageRating: 0,
      totalReviews: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });

    prisma.review.findMany.mockResolvedValueOnce([{ rating: 5 }, { rating: 4 }, { rating: 5 }]);
    const filled = await service.findByProduct('p1');
    expect(filled.summary.averageRating).toBe(4.7);
    expect(filled.summary.distribution[5]).toBe(2);
    expect(filled.summary.distribution[4]).toBe(1);
  });

  it('marks review verified only when a DELIVERED order exists and guards deletion by owner/ADMIN', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.order.findFirst.mockResolvedValueOnce({ id: 'ord-1' });
    prisma.review.upsert.mockResolvedValue({ id: 'r1', isVerified: true });

    const res = await service.upsertReview('u1', 'p1', { rating: 5, comment: '  Great!  ' });
    expect(res.isVerified).toBe(true);
    const upsertArg = prisma.review.upsert.mock.calls[0][0] as {
      create: { isVerified: boolean; comment: string };
    };
    expect(upsertArg.create).toMatchObject({ isVerified: true, comment: 'Great!' });

    prisma.review.findUnique.mockResolvedValueOnce(null);
    await expect(service.removeReview('r-missing', 'u1', Role.CUSTOMER)).rejects.toThrow(
      NotFoundException,
    );

    prisma.review.findUnique.mockResolvedValueOnce({ id: 'r1', userId: 'u1' });
    await expect(service.removeReview('r1', 'u2', Role.CUSTOMER)).rejects.toThrow(
      ForbiddenException,
    );

    prisma.review.findUnique.mockResolvedValueOnce({ id: 'r1', userId: 'u1' });
    prisma.review.delete.mockResolvedValue({});
    expect(await service.removeReview('r1', 'admin-1', Role.ADMIN)).toEqual({
      deleted: true,
      id: 'r1',
    });
  });
});
