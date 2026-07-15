import { describe, expect, it } from 'vitest';
import { isCouponRejectedText, isManualBlockerText } from '../src/server/page-detection';

describe('isManualBlockerText', () => {
  it('does not treat normal order form help text as a manual blocker', () => {
    expect(
      isManualBlockerText('联系方式 请输入联系方式方便查询订单 建议：填写手机号,如填邮箱,卡密将同时发送至邮箱。')
    ).toBe(false);
  });

  it('detects login and captcha prompts', () => {
    expect(isManualBlockerText('请先登录后继续购买')).toBe(true);
    expect(isManualBlockerText('请输入验证码完成安全验证')).toBe(true);
  });

  it('detects rejected coupon text without treating unused status as rejected', () => {
    expect(isCouponRejectedText('优惠券已使用，请更换优惠券')).toBe(true);
    expect(isCouponRejectedText('7913502501 未使用 否 -')).toBe(false);
  });
});
