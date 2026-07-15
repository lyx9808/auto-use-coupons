export interface OrderRequest {
  shopUrl: string;
  coupon: string;
  coupons: string[];
  orderCount: number;
  contact: string;
  securityCode: string;
  purchaseQuantity: number;
  useCoupon: boolean;
}

interface RawOrderRequest {
  shopUrl?: unknown;
  coupon?: unknown;
  couponCount?: unknown;
  orderCount?: unknown;
  contact?: unknown;
  securityCode?: unknown;
  purchaseQuantity?: unknown;
  useCoupon?: unknown;
}

export function parseOrderRequest(raw: RawOrderRequest): OrderRequest {
  const shopUrl = normalizeText(raw.shopUrl);
  const coupon = normalizeText(raw.coupon);
  const orderCount = normalizeInteger(raw.orderCount ?? raw.couponCount, 1, '创建订单数必须是 1 到 99 的整数');
  const contact = normalizeText(raw.contact);
  const securityCode = normalizeText(raw.securityCode);
  const purchaseQuantity = normalizeInteger(raw.purchaseQuantity, 1, '购买数量必须是 1 到 99 的整数');
  const useCoupon = normalizeBoolean(raw.useCoupon, true);
  const coupons = useCoupon ? parseCouponEntries(coupon) : [];

  if (!isHttpUrl(shopUrl)) {
    throw new Error('请输入有效的 http/https 链动小铺地址');
  }

  if (useCoupon && coupons.length === 0) {
    throw new Error('请输入至少 1 张优惠券');
  }

  if (useCoupon && orderCount > coupons.length) {
    throw new Error(`创建订单数不能超过可用优惠券数量（当前 ${coupons.length} 张）`);
  }

  if (!contact) {
    throw new Error('请输入联系方式');
  }

  return {
    shopUrl,
    coupon,
    coupons,
    orderCount,
    contact,
    securityCode,
    purchaseQuantity,
    useCoupon
  };
}

export function parseCouponEntries(value: string): string[] {
  const ignoredValues = new Set([
    '',
    '-',
    '否',
    '是',
    '无',
    '未使用',
    '已使用',
    '未用',
    '已用',
    '不可用',
    '可用'
  ]);
  const seen = new Set<string>();
  const entries: string[] = [];

  for (const rawToken of value.split(/[\r\n\t,，;；]+/)) {
    const token = rawToken.trim();
    if (ignoredValues.has(token) || !looksLikeCouponEntry(token)) {
      continue;
    }

    if (!seen.has(token)) {
      seen.add(token);
      entries.push(token);
    }
  }

  return entries;
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function looksLikeCouponEntry(value: string): boolean {
  return isHttpUrl(value) || /^[a-zA-Z0-9_-]{6,}$/.test(value) || /[\u4e00-\u9fa5].*\d|\d.*[\u4e00-\u9fa5]/.test(value);
}

function normalizeInteger(value: unknown, fallback: number, errorMessage: string): number {
  const normalizedValue = value ?? fallback;
  const parsed = typeof normalizedValue === 'number' ? normalizedValue : Number(String(normalizedValue).trim());

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) {
    throw new Error(errorMessage);
  }

  return parsed;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['false', '0', 'no', 'off'].includes(normalized)) {
      return false;
    }

    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      return true;
    }
  }

  return fallback;
}
