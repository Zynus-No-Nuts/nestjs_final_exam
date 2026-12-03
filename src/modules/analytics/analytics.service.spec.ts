import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AnalyticsService } from './analytics.service.js';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: {
    order: { findMany: ReturnType<typeof vi.fn> };
    user: { count: ReturnType<typeof vi.fn> };
    product: { findMany: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    prisma = {
      order: { findMany: vi.fn() },
      user: { count: vi.fn() },
      product: { findMany: vi.fn(), count: vi.fn() },
    };
    service = new AnalyticsService(prisma as unknown as PrismaService);
  });

  it('clamps periodDays, excludes PENDING/CANCELLED from revenue, and sorts dailyRevenue & topProducts', async () => {
    prisma.order.findMany.mockResolvedValue([
      {
        id: 'o1',
        status: OrderStatus.DELIVERED,
        totalAmount: new Prisma.Decimal('10000000'),
        createdAt: new Date('2026-11-20T10:00:00.000Z'),
        items: [
          {
            productId: 'p1',
            productName: 'iPhone',
            quantity: 1,
            subtotal: new Prisma.Decimal('10000000'),
          },
        ],
      },
      {
        id: 'o2',
        status: OrderStatus.PAID,
        totalAmount: new Prisma.Decimal('5000000'),
        createdAt: new Date('2026-11-18T10:00:00.000Z'),
        items: [
          {
            productId: 'p2',
            productName: 'Headphones',
            quantity: 2,
            subtotal: new Prisma.Decimal('5000000'),
          },
        ],
      },
      {
        id: 'o3',
        status: OrderStatus.PENDING,
        totalAmount: new Prisma.Decimal('99000000'),
        createdAt: new Date('2026-11-21T10:00:00.000Z'),
        items: [],
      },
      {
        id: 'o4',
        status: OrderStatus.CANCELLED,
        totalAmount: new Prisma.Decimal('88000000'),
        createdAt: new Date('2026-11-21T10:00:00.000Z'),
        items: [],
      },
    ]);
    prisma.user.count.mockResolvedValue(12);
    prisma.product.findMany.mockResolvedValue([{ id: 'p1', name: 'iPhone', stock: 2 }]);
    prisma.product.count.mockResolvedValue(26);

    const res = await service.getDashboardStats(9999);
    expect(res.periodDays).toBe(365);
    expect(res.kpis).toEqual({
      totalRevenue: 15000000,
      totalOrders: 4,
      newCustomers: 12,
      lowStockCount: 1,
      totalProducts: 26,
    });
    expect(res.ordersByStatus).toEqual({
      PENDING: 1,
      PAID: 1,
      SHIPPING: 0,
      DELIVERED: 1,
      CANCELLED: 1,
    });
    expect(res.dailyRevenue).toEqual([
      { date: '2026-11-18', revenue: 5000000 },
      { date: '2026-11-20', revenue: 10000000 },
    ]);
    expect(res.topProducts[0].productId).toBe('p1');
  });
});
