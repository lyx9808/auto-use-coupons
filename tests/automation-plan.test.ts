import { describe, expect, it } from 'vitest';
import { createAutomationPlan } from '../src/server/automation-plan';

describe('createAutomationPlan', () => {
  it('creates one batch step from the coupon pool', () => {
    const plan = createAutomationPlan({
      shopUrl: 'https://shop.example.com/item',
      coupon: '7913502501\n8845931186\n1425870913',
      coupons: ['7913502501', '8845931186', '1425870913'],
      orderCount: 2,
      contact: 'user@example.com',
      securityCode: 'safe-123',
      purchaseQuantity: 1,
      useCoupon: true
    });

    expect(plan).toEqual([
      {
        kind: 'run-order-batch',
        shopUrl: 'https://shop.example.com/item',
        coupons: ['7913502501', '8845931186', '1425870913'],
        orderCount: 2,
        contact: 'user@example.com',
        securityCode: 'safe-123',
        purchaseQuantity: 1,
        useCoupon: true
      }
    ]);
  });

  it('supports creating multiple orders without coupons', () => {
    const plan = createAutomationPlan({
      shopUrl: 'https://shop.example.com/item',
      coupon: '',
      coupons: [],
      orderCount: 3,
      contact: 'user@example.com',
      securityCode: '',
      purchaseQuantity: 1,
      useCoupon: false
    });

    expect(plan[0]).toMatchObject({
      kind: 'run-order-batch',
      coupons: [],
      orderCount: 3,
      useCoupon: false
    });
  });
});
