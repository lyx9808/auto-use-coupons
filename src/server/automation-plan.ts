import type { OrderRequest } from '../shared/order-request';

export type AutomationStep =
  | {
      kind: 'run-order-batch';
      shopUrl: string;
      coupons: string[];
      orderCount: number;
      contact: string;
      securityCode: string;
      purchaseQuantity: number;
      useCoupon: boolean;
    }
  | PrepareOrderFormStep;

export interface PrepareOrderFormStep {
  kind: 'prepare-order-form';
  useCoupon: boolean;
  coupon: string;
  contact: string;
  securityCode: string;
  purchaseQuantity: number;
}

export function createAutomationPlan(request: OrderRequest): AutomationStep[] {
  return [
    {
      kind: 'run-order-batch',
      shopUrl: request.shopUrl,
      coupons: request.coupons,
      orderCount: request.orderCount,
      contact: request.contact,
      securityCode: request.securityCode,
      purchaseQuantity: request.purchaseQuantity,
      useCoupon: request.useCoupon
    }
  ];
}
