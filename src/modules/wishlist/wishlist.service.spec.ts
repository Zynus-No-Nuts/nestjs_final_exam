import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { WishlistService } from './wishlist.service.js';

describe('WishlistService', () => {
  let service: WishlistService;
  let prisma: {
    product: { findUnique: ReturnType<typeof vi.fn> };
    wishlistItem: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      product: { findUnique: vi.fn() },
      wishlistItem: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new WishlistService(prisma as unknown as PrismaService);
  });

  it('lists wishlisted items and toggles add/remove while rejecting missing products', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);
    await expect(service.toggle('u1', 'missing')).rejects.toThrow(NotFoundException);

    prisma.product.findUnique.mockResolvedValue({ id: 'p1' });
    prisma.wishlistItem.findUnique.mockResolvedValueOnce(null);
    prisma.wishlistItem.create.mockResolvedValue({ id: 'w1' });
    expect(await service.toggle('u1', 'p1')).toEqual({ wishlisted: true, productId: 'p1' });

    prisma.wishlistItem.findUnique.mockResolvedValueOnce({ id: 'w1' });
    prisma.wishlistItem.delete.mockResolvedValue({});
    expect(await service.toggle('u1', 'p1')).toEqual({ wishlisted: false, productId: 'p1' });

    prisma.wishlistItem.findMany.mockResolvedValue([
      { id: 'w1', productId: 'p1', createdAt: new Date(), product: { id: 'p1', name: 'Phone' } },
    ]);
    const list = await service.list('u1');
    expect(list).toHaveLength(1);
    expect(list[0].productId).toBe('p1');
  });
});
