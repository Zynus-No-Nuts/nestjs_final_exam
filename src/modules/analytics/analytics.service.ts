import { Injectable } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats(days = 30) {
    const safeDays = Math.min(365, Math.max(1, days));
    const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

    const [orders, newCustomers, lowStockProducts, totalProducts] = await Promise.all([
      this.prisma.order.findMany({
        where: { createdAt: { gte: since } },
        select: {
          id: true,
          status: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              productId: true,
              productName: true,
              quantity: true,
              subtotal: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.user.count({
        where: { role: Role.CUSTOMER, createdAt: { gte: since } },
      }),
      this.prisma.product.findMany({
        where: { isActive: true, stock: { lte: 5 } },
        select: { id: true, name: true, sku: true, stock: true, price: true },
        orderBy: { stock: 'asc' },
        take: 10,
      }),
      this.prisma.product.count(),
    ]);

    const revenueStatuses = new Set<OrderStatus>([
      OrderStatus.PAID,
      OrderStatus.SHIPPING,
      OrderStatus.DELIVERED,
    ]);

    let totalRevenue = 0;
    const ordersByStatus: Record<OrderStatus, number> = {
      PENDING: 0,
      PAID: 0,
      SHIPPING: 0,
      DELIVERED: 0,
      CANCELLED: 0,
    };

    const dailyMap = new Map<string, number>();
    const topProductMap = new Map<
      string,
      { productId: string; productName: string; unitsSold: number; revenue: number }
    >();

    for (const order of orders) {
      ordersByStatus[order.status] = (ordersByStatus[order.status] ?? 0) + 1;
      const amount = Number(order.totalAmount);

      if (revenueStatuses.has(order.status)) {
        totalRevenue += amount;
        const dayKey = order.createdAt.toISOString().slice(0, 10);
        dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + amount);

        for (const item of order.items) {
          const prev = topProductMap.get(item.productId) ?? {
            productId: item.productId,
            productName: item.productName,
            unitsSold: 0,
            revenue: 0,
          };
          prev.unitsSold += item.quantity;
          prev.revenue += Number(item.subtotal);
          topProductMap.set(item.productId, prev);
        }
      }
    }

    const dailyRevenue = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, revenue]) => ({ date, revenue }));

    const topProducts = Array.from(topProductMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      periodDays: safeDays,
      kpis: {
        totalRevenue,
        totalOrders: orders.length,
        newCustomers,
        lowStockCount: lowStockProducts.length,
        totalProducts,
      },
      ordersByStatus,
      dailyRevenue,
      topProducts,
      lowStockProducts,
    };
  }
}
