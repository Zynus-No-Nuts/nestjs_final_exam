import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DiscountType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { UpdateCouponDto } from './dto/update-coupon.dto.js';

export interface ComputedDiscount {
  couponId: string;
  code: string;
  discountType: DiscountType;
  discountValue: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  finalTotal: Prisma.Decimal;
  usageLimit: number | null;
}

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: CreateCouponDto) {
    if (dto.discountType === DiscountType.PERCENT && dto.discountValue > 100) {
      throw new BadRequestException('Phần trăm giảm giá không được vượt quá 100%');
    }

    return this.prisma.coupon.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        discountType: dto.discountType,
        discountValue: new Prisma.Decimal(dto.discountValue),
        minOrderAmount: new Prisma.Decimal(dto.minOrderAmount ?? 0),
        maxDiscount: dto.maxDiscount !== undefined ? new Prisma.Decimal(dto.maxDiscount) : null,
        usageLimit: dto.usageLimit ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateCouponDto) {
    const existing = await this.prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Coupon not found');
    }

    const nextType = dto.discountType ?? existing.discountType;
    const nextValue = dto.discountValue ?? Number(existing.discountValue);
    if (nextType === DiscountType.PERCENT && nextValue > 100) {
      throw new BadRequestException('Phần trăm giảm giá không được vượt quá 100%');
    }

    return this.prisma.coupon.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.discountType !== undefined ? { discountType: dto.discountType } : {}),
        ...(dto.discountValue !== undefined
          ? { discountValue: new Prisma.Decimal(dto.discountValue) }
          : {}),
        ...(dto.minOrderAmount !== undefined
          ? { minOrderAmount: new Prisma.Decimal(dto.minOrderAmount) }
          : {}),
        ...(dto.maxDiscount !== undefined
          ? { maxDiscount: new Prisma.Decimal(dto.maxDiscount) }
          : {}),
        ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
        ...(dto.expiresAt !== undefined ? { expiresAt: new Date(dto.expiresAt) } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      throw new NotFoundException('Coupon not found');
    }
    await this.prisma.coupon.delete({ where: { id } });
    return { deleted: true, id };
  }

  async validateAndCompute(
    rawCode: string,
    subtotal: Prisma.Decimal,
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<ComputedDiscount> {
    const code = rawCode.trim().toUpperCase();
    const coupon = await tx.coupon.findUnique({ where: { code } });

    if (!coupon?.isActive) {
      throw new BadRequestException('Mã giảm giá không tồn tại hoặc đã ngừng hoạt động');
    }

    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Mã giảm giá đã hết hạn sử dụng');
    }

    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Mã giảm giá đã hết lượt sử dụng');
    }

    if (subtotal.comparedTo(coupon.minOrderAmount) < 0) {
      throw new BadRequestException(
        `Đơn hàng tối thiểu ${Number(coupon.minOrderAmount).toLocaleString('vi-VN')} ₫ để áp dụng mã ${code}`,
      );
    }

    let discountAmount =
      coupon.discountType === DiscountType.PERCENT
        ? subtotal.mul(coupon.discountValue).div(100)
        : new Prisma.Decimal(coupon.discountValue);

    if (coupon.maxDiscount && discountAmount.comparedTo(coupon.maxDiscount) > 0) {
      discountAmount = new Prisma.Decimal(coupon.maxDiscount);
    }

    if (discountAmount.comparedTo(subtotal) > 0) {
      discountAmount = new Prisma.Decimal(subtotal);
    }

    const roundedDiscount = new Prisma.Decimal(discountAmount.toFixed(2));
    const finalTotal = subtotal.sub(roundedDiscount);

    return {
      couponId: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountAmount: roundedDiscount,
      finalTotal,
      usageLimit: coupon.usageLimit,
    };
  }
}
