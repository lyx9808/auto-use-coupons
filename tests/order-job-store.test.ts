import { describe, expect, it } from 'vitest';
import { OrderJobStore } from '../src/server/order-job-store';

describe('OrderJobStore', () => {
  it('creates jobs with a queued status and first log entry', () => {
    const store = new OrderJobStore(() => new Date('2026-07-15T10:00:00.000Z'));
    const job = store.create({
      shopUrl: 'https://example.com/goods/123',
      coupon: '7913502501',
      coupons: ['7913502501'],
      orderCount: 1,
      contact: 'user@example.com',
      securityCode: '',
      purchaseQuantity: 1,
      useCoupon: true
    });

    expect(job.status).toBe('queued');
    expect(job.logs).toEqual([
      {
        at: '2026-07-15T10:00:00.000Z',
        level: 'info',
        message: '任务已创建，等待浏览器启动'
      }
    ]);
  });

  it('updates status and appends ordered logs', () => {
    const dates = [
      new Date('2026-07-15T10:00:00.000Z'),
      new Date('2026-07-15T10:00:01.000Z'),
      new Date('2026-07-15T10:00:02.000Z')
    ];
    const store = new OrderJobStore(() => dates.shift() ?? new Date());
    const job = store.create({
      shopUrl: 'https://example.com/goods/123',
      coupon: '7913502501',
      coupons: ['7913502501'],
      orderCount: 1,
      contact: 'user@example.com',
      securityCode: '',
      purchaseQuantity: 1,
      useCoupon: true
    });

    store.update(job.id, { status: 'running' });
    store.appendLog(job.id, 'info', '浏览器已启动');

    expect(store.get(job.id)).toMatchObject({
      id: job.id,
      status: 'running',
      logs: [
        { at: '2026-07-15T10:00:00.000Z', level: 'info', message: '任务已创建，等待浏览器启动' },
        { at: '2026-07-15T10:00:02.000Z', level: 'info', message: '浏览器已启动' }
      ]
    });
  });
});
