import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CartService } from './cart.service.js';

describe('CartService', () => {
  let service: CartService;
  let prisma: {
    product: { findUnique: ReturnType<typeof vi.fn> };
    cart: { upsert: ReturnType<typeof vi.fn>; findUniqueOrThrow: ReturnType<typeof vi.fn> };
    cartItem: {
      findUnique: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      product: { findUnique: vi.fn() },
      cart: { upsert: vi.fn(), findUniqueOrThrow: vi.fn() },
      cartItem: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        deleteMany: vi.fn(),
      },
    };
    service = new CartService(prisma as unknown as PrismaService);
  });

  it('computes exact decimal subtotals and totalAmount in getCart', async () => {
    prisma.cart.upsert.mockResolvedValue({ id: 'c1', userId: 'u1' });
    prisma.cart.findUniqueOrThrow.mockResolvedValue({
      id: 'c1',
      userId: 'u1',
      updatedAt: new Date(),
      items: [
        {
          id: 'ci1',
          productId: 'p1',
          quantity: 2,
          product: {
            id: 'p1',
            name: 'Phone',
            slug: 'phone',
            sku: 'SKU-1',
            price: new Prisma.Decimal('1000000.50'),
            stock: 5,
            images: [],
            isActive: true,
          },
        },
        {
          id: 'ci2',
          productId: 'p2',
          quantity: 3,
          product: {
            id: 'p2',
            name: 'Case',
            slug: 'case',
            sku: 'SKU-2',
            price: new Prisma.Decimal('250000.25'),
            stock: 10,
            images: [],
            isActive: true,
          },
        },
      ],
    });

    const cart = await service.getCart('u1');
    expect(cart.totalItems).toBe(5);
    expect(cart.totalAmount).toBe('2750001.75');
  });

  it('rejects missing/inactive product and cumulative stock overflow on addItem', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);
    await expect(service.addItem('u1', { productId: 'p1', quantity: 1 })).rejects.toThrow(
      NotFoundException,
    );

    prisma.product.findUnique.mockResolvedValueOnce({
      id: 'p1',
      name: 'Hidden',
      stock: 10,
      isActive: false,
    });
    await expect(service.addItem('u1', { productId: 'p1', quantity: 1 })).rejects.toThrow(
      NotFoundException,
    );

    prisma.product.findUnique.mockResolvedValueOnce({
      id: 'p1',
      name: 'Phone',
      stock: 5,
      isActive: true,
    });
    prisma.cart.upsert.mockResolvedValue({ id: 'c1', userId: 'u1' });
    prisma.cartItem.findUnique.mockResolvedValue({ id: 'ci1', quantity: 4 });

    await expect(service.addItem('u1', { productId: 'p1', quantity: 2 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('validates item presence, active status, and stock on updateItemQuantity and removeItem', async () => {
    prisma.cart.upsert.mockResolvedValue({ id: 'c1', userId: 'u1' });

    prisma.cartItem.findUnique.mockResolvedValueOnce(null);
    await expect(service.updateItemQuantity('u1', 'p1', { quantity: 2 })).rejects.toThrow(
      NotFoundException,
    );

    prisma.cartItem.findUnique.mockResolvedValueOnce({
      id: 'ci1',
      product: { id: 'p1', name: 'Draft', stock: 10, isActive: false },
    });
    await expect(service.updateItemQuantity('u1', 'p1', { quantity: 2 })).rejects.toThrow(
      BadRequestException,
    );

    prisma.cartItem.findUnique.mockResolvedValueOnce({
      id: 'ci1',
      product: { id: 'p1', name: 'Phone', stock: 2, isActive: true },
    });
    await expect(service.updateItemQuantity('u1', 'p1', { quantity: 5 })).rejects.toThrow(
      BadRequestException,
    );

    prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.removeItem('u1', 'p-missing')).rejects.toThrow(NotFoundException);

    prisma.cartItem.deleteMany.mockResolvedValueOnce({ count: 2 });
    prisma.cart.findUniqueOrThrow.mockResolvedValue({
      id: 'c1',
      userId: 'u1',
      updatedAt: new Date(),
      items: [],
    });
    const cleared = await service.clearCart('u1');
    expect(cleared.totalItems).toBe(0);
    expect(cleared.totalAmount).toBe('0.00');
  });
});
