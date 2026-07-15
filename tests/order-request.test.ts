import { describe, expect, it } from 'vitest';
import { parseCouponEntries, parseOrderRequest } from '../src/shared/order-request';

describe('parseCouponEntries', () => {
  it('extracts coupon codes from pasted table-like text and ignores status columns', () => {
    expect(
      parseCouponEntries(`
7913502501
未使用
否
-
8845931186
未使用
否
-
1425870913
未使用
否
-
`)
    ).toEqual(['7913502501', '8845931186', '1425870913']);
  });

  it('keeps coupon links and removes duplicates', () => {
    expect(parseCouponEntries('https://shop.example.com/coupon/a\nhttps://shop.example.com/coupon/a\nABC12345')).toEqual([
      'https://shop.example.com/coupon/a',
      'ABC12345'
    ]);
  });
});

describe('parseOrderRequest', () => {
  it('normalizes a valid batch order request', () => {
    expect(
      parseOrderRequest({
        shopUrl: '  https://example.com/goods/123  ',
        coupon: '7913502501\n8845931186\n1425870913',
        orderCount: '2',
        contact: '  user@example.com  ',
        securityCode: '  safe-123  ',
        purchaseQuantity: '1',
        useCoupon: true
      })
    ).toEqual({
      shopUrl: 'https://example.com/goods/123',
      coupon: '7913502501\n8845931186\n1425870913',
      coupons: ['7913502501', '8845931186', '1425870913'],
      orderCount: 2,
      contact: 'user@example.com',
      securityCode: 'safe-123',
      purchaseQuantity: 1,
      useCoupon: true
    });
  });

  it('rejects non-http shop URLs', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'ftp://example.com/goods/123',
        coupon: '7913502501',
        orderCount: 1,
        contact: 'user@example.com'
      })
    ).toThrow('请输入有效的 http/https 链动小铺地址');
  });

  it('rejects missing coupon text when coupon usage is enabled', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '',
        orderCount: 1,
        contact: 'user@example.com',
        useCoupon: true
      })
    ).toThrow('请输入至少 1 张优惠券');
  });

  it('allows empty coupon when coupon usage is disabled', () => {
    expect(
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '',
        orderCount: 1,
        contact: 'user@example.com',
        useCoupon: false
      })
    ).toMatchObject({
      coupon: '',
      coupons: [],
      useCoupon: false
    });
  });

  it('rejects missing contact information', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '7913502501',
        orderCount: 1,
        contact: ''
      })
    ).toThrow('请输入联系方式');
  });

  it('allows empty security code for shops that do not require it', () => {
    expect(
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '7913502501',
        orderCount: 1,
        contact: 'user@example.com',
        securityCode: ''
      })
    ).toMatchObject({
      securityCode: ''
    });
  });

  it('requires order count between 1 and 99', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '7913502501',
        orderCount: 0,
        contact: 'user@example.com'
      })
    ).toThrow('创建订单数必须是 1 到 99 的整数');
  });

  it('rejects order count greater than available coupons', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '7913502501\n8845931186',
        orderCount: 3,
        contact: 'user@example.com',
        useCoupon: true
      })
    ).toThrow('创建订单数不能超过可用优惠券数量（当前 2 张）');
  });

  it('requires purchase quantity between 1 and 99', () => {
    expect(() =>
      parseOrderRequest({
        shopUrl: 'https://example.com/goods/123',
        coupon: '7913502501',
        orderCount: 1,
        contact: 'user@example.com',
        purchaseQuantity: 0
      })
    ).toThrow('购买数量必须是 1 到 99 的整数');
  });
});
