import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateReviewDto } from './dto/create-review.dto.js';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const reviews = await this.prisma.review.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, fullName: true, username: true, avatarUrl: true },
        },
      },
    });

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const rev of reviews) {
      distribution[rev.rating] = (distribution[rev.rating] ?? 0) + 1;
      sum += rev.rating;
    }

    const totalReviews = reviews.length;
    const averageRating = totalReviews > 0 ? Number((sum / totalReviews).toFixed(1)) : 0;

    return {
      summary: {
        averageRating,
        totalReviews,
        distribution,
      },
      items: reviews,
    };
  }

  async upsertReview(userId: string, productId: string, dto: CreateReviewDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const deliveredOrder = await this.prisma.order.findFirst({
      where: {
        userId,
        status: OrderStatus.DELIVERED,
        items: { some: { productId } },
      },
      select: { id: true },
    });

    const isVerified = Boolean(deliveredOrder);

    return this.prisma.review.upsert({
      where: { userId_productId: { userId, productId } },
      update: {
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        isVerified,
      },
      create: {
        userId,
        productId,
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        isVerified,
      },
      include: {
        user: {
          select: { id: true, fullName: true, username: true, avatarUrl: true },
        },
      },
    });
  }

  async removeReview(reviewId: string, userId: string, role: Role) {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true },
    });
    if (!review) {
      throw new NotFoundException('Review not found');
    }
    if (role !== Role.ADMIN && review.userId !== userId) {
      throw new ForbiddenException('You can only delete your own review');
    }
    await this.prisma.review.delete({ where: { id: reviewId } });
    return { deleted: true, id: reviewId };
  }
}
