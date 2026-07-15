const LOGIN_OR_CAPTCHA_PATTERNS = [
  /请先登录/,
  /登录后/,
  /登陆后/,
  /请输入密码/,
  /验证码/,
  /安全验证/,
  /滑块验证/,
  /人机验证/
];

const PAYMENT_PATTERNS = [/待支付/, /去支付/, /立即支付/, /确认付款/, /收银台/, /订单支付/, /支付订单/, /付款/];
const COUPON_REJECTED_PATTERNS = [
  /优惠券已使用/,
  /优惠券已被使用/,
  /优惠券已失效/,
  /优惠券不存在/,
  /优惠券不可用/,
  /优惠券无效/,
  /券码错误/,
  /券码无效/,
  /已被使用/,
  /已失效/,
  /不存在/,
  /不可用/
];

export function isManualBlockerText(text: string): boolean {
  return LOGIN_OR_CAPTCHA_PATTERNS.some((pattern) => pattern.test(text));
}

export function isPaymentText(text: string): boolean {
  return PAYMENT_PATTERNS.some((pattern) => pattern.test(text));
}

export function isCouponRejectedText(text: string): boolean {
  const withoutUnusedStatus = text.replace(/未使用/g, '');
  return COUPON_REJECTED_PATTERNS.some((pattern) => pattern.test(withoutUnusedStatus));
}
