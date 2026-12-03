import { PaymentMethod, PaymentStatus } from '@prisma/client';
import { CodPaymentStrategy } from './cod-payment.strategy.js';

describe('CodPaymentStrategy', () => {
  const strategy = new CodPaymentStrategy();

  it('registers COD payment in PENDING status with COD- transaction ID', async () => {
    const res = await strategy.processPayment({
      orderId: 'ord-1',
      orderNumber: 'ORD-20261203-AAAAAA',
      userId: 'user-1',
      amount: 1500000,
      currency: 'VND',
    });

    expect(strategy.method).toBe(PaymentMethod.COD);
    expect(res.status).toBe(PaymentStatus.PENDING);
    expect(res.provider).toBe(PaymentMethod.COD);
    expect(res.transactionId).toMatch(/^COD-/);
  });

  it('cancels COD payment on refund without charge', async () => {
    const res = await strategy.refundPayment('COD-123');
    expect(res.success).toBe(true);
    expect(res.refundTransactionId).toBe('COD-CANCEL-COD-123');
  });
});
