import path from 'node:path';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright';
import { createAutomationPlan, type AutomationStep, type PrepareOrderFormStep } from './automation-plan';
import { getJobProfileDir } from './browser-profile';
import { OrderJobStore } from './order-job-store';
import { isCouponRejectedText, isManualBlockerText, isPaymentText } from './page-detection';
import { isHttpUrl } from '../shared/order-request';
import type { OrderJob, OrderJobLogLevel } from '../shared/order-job';

type LogFn = (level: OrderJobLogLevel, message: string) => void;

const COUPON_ENTRY_PATTERNS = [/优惠券/, /领券/, /券/];
const CLAIM_PATTERNS = [/立即领取/, /一键领取/, /领券/, /领取/, /抢券/];
const BUY_PATTERNS = [/立即购买/, /马上购买/, /立即抢购/, /马上抢/, /去购买/, /购买/];
const CONFIRM_PATTERNS = [/确定/, /确认/, /选好了/, /完成/];
const SUBMIT_ORDER_PATTERNS = [/提交订单/, /确认订单/, /立即下单/, /去结算/, /提交/];
const ALIPAY_PATTERNS = [/支付宝/, /Alipay/i];

export class PlaywrightAutomationRunner {
  private readonly retainedContexts = new Map<string, BrowserContext>();

  constructor(
    private readonly store: OrderJobStore,
    private readonly userDataDir = path.join(process.cwd(), '.browser-profile')
  ) {}

  async run(jobId: string): Promise<void> {
    const job = this.store.get(jobId);
    if (!job) {
      return;
    }

    let context: BrowserContext | undefined;

    try {
      this.store.update(job.id, { status: 'running' });
      this.log(job.id, 'info', '正在准备本机 Chrome/Edge 浏览器');

      context = await this.getBrowserContext(job.id);
      this.retainedContexts.set(job.id, context);

      this.log(job.id, 'success', '浏览器已启动，使用 .browser-profile 保存登录状态');

      const plan = createAutomationPlan(job.request);
      for (const step of plan) {
        const shouldContinue = await this.performStep(job, context, step);
        if (!shouldContinue) {
          return;
        }
      }
    } catch (error) {
      const current = this.store.get(job.id);
      if (current?.status === 'waiting_for_user') {
        return;
      }

      const message = error instanceof Error ? error.message : String(error);
      this.store.update(job.id, { status: 'failed', error: message });
      this.log(job.id, 'error', `自动化中断：${message}`);
      if (context) {
        this.log(job.id, 'warning', '浏览器窗口已保留，方便你查看当前页面');
      }
    }
  }

  private async performStep(job: OrderJob, context: BrowserContext, step: AutomationStep): Promise<boolean> {
    const log = (level: OrderJobLogLevel, message: string) => this.log(job.id, level, message);

    switch (step.kind) {
      case 'run-order-batch':
        await this.runOrderBatch(job, context, step);
        return false;
    }

    return false;
  }

  private async runOrderBatch(
    job: OrderJob,
    context: BrowserContext,
    step: Extract<AutomationStep, { kind: 'run-order-batch' }>
  ): Promise<void> {
    const log = (level: OrderJobLogLevel, message: string) => this.log(job.id, level, message);
    const couponAttempts = step.useCoupon ? step.coupons : Array.from({ length: step.orderCount }, () => '');
    let createdOrders = 0;
    let skippedCoupons = 0;

    log(
      'info',
      step.useCoupon
        ? `准备创建 ${step.orderCount} 个订单，券池共 ${step.coupons.length} 张`
        : `准备创建 ${step.orderCount} 个无优惠券订单`
    );

    for (let index = 0; index < couponAttempts.length && createdOrders < step.orderCount; index += 1) {
      const coupon = couponAttempts[index] ?? '';
      const page = await context.newPage();
      await page.bringToFront();

      log(
        'info',
        step.useCoupon
          ? `开始尝试优惠券 ${index + 1}/${couponAttempts.length}：${coupon}`
          : `开始创建订单 ${createdOrders + 1}/${step.orderCount}`
      );

      await page.goto(step.shopUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await waitForPageSettled(page);
      if (await this.pauseForManualBlocker(job.id, page)) {
        return;
      }

      await prepareOrderForm(
        page,
        {
          kind: 'prepare-order-form',
          useCoupon: step.useCoupon,
          coupon,
          contact: step.contact,
          securityCode: step.securityCode,
          purchaseQuantity: step.purchaseQuantity
        },
        log
      );

      if (step.useCoupon && (await isCouponRejectedPage(page))) {
        skippedCoupons += 1;
        log('warning', `优惠券不可用，已跳过：${coupon}`);
        await page.close().catch(() => undefined);
        continue;
      }

      await createOrder(page, log);
      await waitForPageSettled(page);

      if (step.useCoupon && (await isCouponRejectedPage(page))) {
        skippedCoupons += 1;
        log('warning', `下单时检测到优惠券不可用，已跳过：${coupon}`);
        await page.close().catch(() => undefined);
        continue;
      }

      if (await this.pauseForManualBlocker(job.id, page)) {
        return;
      }

      if (!(await isPaymentPage(page))) {
        this.store.update(job.id, { status: 'waiting_for_user' });
        log('warning', '当前订单未能确认进入待支付/收银台页面，已保留浏览器等待你检查');
        return;
      }

      createdOrders += 1;
      log('success', `已创建第 ${createdOrders}/${step.orderCount} 个待支付订单`);
    }

    if (createdOrders >= step.orderCount) {
      this.store.update(job.id, { status: 'ready_to_pay' });
      log('success', `已创建 ${createdOrders} 个待支付订单，跳过不可用优惠券 ${skippedCoupons} 张`);
      return;
    }

    this.store.update(job.id, { status: 'waiting_for_user' });
    log('warning', `只创建了 ${createdOrders}/${step.orderCount} 个订单，券池已耗尽或剩余优惠券不可用`);
  }

  private async pauseForManualBlocker(jobId: string, page: Page): Promise<boolean> {
    if (!(await hasBodyText(page, isManualBlockerText))) {
      return false;
    }

    this.store.update(jobId, { status: 'waiting_for_user' });
    this.log(jobId, 'warning', '检测到登录、验证码或安全验证页面；已暂停自动化，浏览器保持打开等待人工处理');
    return true;
  }

  private log(jobId: string, level: OrderJobLogLevel, message: string): void {
    this.store.appendLog(jobId, level, message);
  }

  private async getBrowserContext(jobId: string): Promise<BrowserContext> {
    const existingContext = [...this.retainedContexts.values()].find((context) => context.pages().length > 0);
    if (existingContext) {
      this.log(jobId, 'info', '复用已保留的浏览器窗口');
      return existingContext;
    }

    return launchBrowserContext(getJobProfileDir(this.userDataDir, jobId), (level, message) =>
      this.log(jobId, level, message)
    );
  }
}

async function claimCoupons(page: Page, coupon: string, count: number, log: LogFn): Promise<void> {
  log('info', `准备领取或选择优惠券：${coupon}，目标数量 ${count} 张`);

  if (!isHttpUrl(coupon)) {
    await clickFirst(page, COUPON_ENTRY_PATTERNS, log, '打开优惠券区域');
    await clickTextIfPresent(page, coupon, log);
  }

  let claimed = 0;
  for (let index = 0; index < count; index += 1) {
    const clicked = await clickFirst(page, CLAIM_PATTERNS, log, `领取第 ${index + 1} 张优惠券`);
    if (!clicked) {
      log('warning', `未找到第 ${index + 1} 张优惠券的领取按钮，停止继续领取`);
      break;
    }

    claimed += 1;
    await page.waitForTimeout(700);
  }

  if (claimed > 0) {
    log('success', `已尝试领取 ${claimed} 张优惠券`);
  }
}

async function prepareOrderForm(
  page: Page,
  step: PrepareOrderFormStep,
  log: LogFn
): Promise<void> {
  log('info', '准备填写订单页表单');

  await setPurchaseQuantity(page, step.purchaseQuantity, log);

  if (step.useCoupon) {
    await ensureCouponEnabled(page, log);
    await fillInputByPlaceholder(page, [/请输入优惠券/, /优惠券/], step.coupon, '填写优惠券', log);
  } else {
    log('info', '本次任务未启用优惠券，跳过优惠券勾选和填写');
  }

  await fillInputByPlaceholder(page, [/请输入联系方式/, /联系方式/, /查询订单/, /手机|邮箱|卡密/], step.contact, '填写联系方式', log);
  await fillSecurityCodeIfNeeded(page, step.securityCode, log);
  await clickFirst(page, ALIPAY_PATTERNS, log, '选择支付方式');
}

async function fillSecurityCodeIfNeeded(page: Page, securityCode: string, log: LogFn): Promise<void> {
  const input = await findInputByPlaceholder(page, [/安全密码/, /安全码/, /卡密安全/]);
  if (!input) {
    log('info', '当前页面未发现安全密码输入框');
    return;
  }

  if (!securityCode) {
    throw new Error('当前商品需要填写安全密码，请在前端填写安全码后重试');
  }

  await input.fill(securityCode, { timeout: 3000 });
  log('info', '已填写安全密码');
}

async function createOrder(page: Page, log: LogFn): Promise<void> {
  const clickedBuy = await clickFirst(page, BUY_PATTERNS, log, '点击购买入口');
  if (!clickedBuy) {
    log('warning', '没有找到购买入口，可能页面已经在下单流程中');
  }

  await page.waitForTimeout(800);
  if (await isPaymentPage(page)) {
    return;
  }

  await clickFirst(page, CONFIRM_PATTERNS, log, '确认商品规格或弹窗');
  await page.waitForTimeout(800);
  if (await isPaymentPage(page)) {
    return;
  }

  const submitted = await clickFirst(page, SUBMIT_ORDER_PATTERNS, log, '提交订单');
  if (!submitted) {
    if (clickedBuy) {
      log('warning', '已点击购买按钮，但没有发现二次提交按钮；继续进入支付页检测');
      return;
    }

    throw new Error('没有找到提交订单按钮，请检查页面是否需要手动选择规格、填写信息或选择地址');
  }

  await waitForPageSettled(page);
}

async function setPurchaseQuantity(page: Page, quantity: number, log: LogFn): Promise<void> {
  if (quantity <= 1) {
    log('info', '购买数量为 1，保持默认数量');
    return;
  }

  const plusLocators = [
    page.getByRole('button', { name: /^\+$/ }).last(),
    page.locator('button:has-text("+")').last(),
    page.getByText(/^\+$/).last()
  ];

  let clicked = 0;
  for (let index = 1; index < quantity; index += 1) {
    const clickedOnce = await clickAnyLocator(plusLocators);
    if (!clickedOnce) {
      log('warning', `未找到购买数量加号，当前只尝试增加到 ${clicked + 1} 件`);
      return;
    }

    clicked += 1;
    await page.waitForTimeout(250);
  }

  log('info', `已尝试设置购买数量为 ${quantity}`);
}

async function ensureCouponEnabled(page: Page, log: LogFn): Promise<void> {
  const checkboxLocators = [
    page.getByRole('checkbox', { name: /使用优惠券/ }).first(),
    page.locator('label:has-text("使用优惠券") input[type="checkbox"]').first(),
    page.locator('input[type="checkbox"]').first()
  ];

  for (const locator of checkboxLocators) {
    try {
      await locator.waitFor({ state: 'visible', timeout: 1600 });
      const isChecked = await locator.isChecked().catch(() => false);
      if (!isChecked) {
        await locator.check({ timeout: 3000 }).catch(async () => locator.click({ timeout: 3000 }));
      }
      log('info', '已勾选使用优惠券');
      await page.waitForTimeout(300);
      return;
    } catch {
      // Try the next selector.
    }
  }

  const clickedLabel = await clickLocator(page.getByText(/使用优惠券/).first());
  if (clickedLabel) {
    log('info', '已点击使用优惠券文本区域');
    await page.waitForTimeout(300);
    return;
  }

  throw new Error('没有找到“使用优惠券”复选框');
}

async function fillInputByPlaceholder(
  page: Page,
  patterns: RegExp[],
  value: string,
  actionName: string,
  log: LogFn
): Promise<void> {
  const input = await findInputByPlaceholder(page, patterns);
  if (input) {
    await input.fill(value, { timeout: 3000 });
    log('info', `${actionName}：${value}`);
    return;
  }

  throw new Error(`没有找到可填写的输入框：${actionName}`);
}

async function findInputByPlaceholder(page: Page, patterns: RegExp[]): Promise<Locator | undefined> {
  for (const pattern of patterns) {
    const locators = [
      page.getByPlaceholder(pattern).first(),
      page.getByLabel(pattern).first(),
      page.locator(`input[placeholder*="${cssAttributeText(pattern)}"]`).first()
    ];

    for (const locator of locators) {
      try {
        await locator.waitFor({ state: 'visible', timeout: 1600 });
        return locator;
      } catch {
        // Try the next selector.
      }
    }
  }

  return undefined;
}

async function stopBeforePayment(page: Page, log: LogFn): Promise<void> {
  if (await isPaymentPage(page)) {
    log('info', '检测到支付相关页面或支付按钮，按规则停止自动点击');
    return;
  }

  await page.waitForTimeout(1200);
  if (await isPaymentPage(page)) {
    log('info', '检测到支付相关页面或支付按钮，按规则停止自动点击');
  }
}

async function isCouponRejectedPage(page: Page): Promise<boolean> {
  return hasBodyText(page, isCouponRejectedText);
}

async function clickFirst(page: Page, patterns: RegExp[], log: LogFn, actionName: string): Promise<boolean> {
  for (const pattern of patterns) {
    const candidates = [
      page.getByRole('button', { name: pattern }).first(),
      page.getByRole('link', { name: pattern }).first(),
      page.getByText(pattern).first()
    ];

    for (const locator of candidates) {
      if (await clickLocator(locator)) {
        log('info', `${actionName}：${pattern.source}`);
        await waitForPageSettled(page);
        return true;
      }
    }
  }

  return false;
}

async function clickTextIfPresent(page: Page, text: string, log: LogFn): Promise<void> {
  const escaped = escapeRegExp(text);
  const locator = page.getByText(new RegExp(escaped)).first();
  if (await clickLocator(locator)) {
    log('info', `已点击匹配优惠券文本：${text}`);
    await waitForPageSettled(page);
  }
}

async function clickLocator(locator: Locator): Promise<boolean> {
  try {
    await locator.waitFor({ state: 'visible', timeout: 1600 });
    await locator.click({ timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

async function clickAnyLocator(locators: Locator[]): Promise<boolean> {
  for (const locator of locators) {
    if (await clickLocator(locator)) {
      return true;
    }
  }

  return false;
}

async function waitForPageSettled(page: Page): Promise<void> {
  await page.waitForLoadState('domcontentloaded', { timeout: 15_000 }).catch(() => undefined);
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => undefined);
}

async function isPaymentPage(page: Page): Promise<boolean> {
  const url = page.url();
  return /pay|cashier|payment|trade/i.test(url) || (await hasBodyText(page, isPaymentText));
}

async function hasBodyText(page: Page, predicate: (text: string) => boolean): Promise<boolean> {
  try {
    const bodyText = await page.locator('body').innerText({ timeout: 2500 });
    return predicate(bodyText);
  } catch {
    return false;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cssAttributeText(pattern: RegExp): string {
  return pattern.source.replace(/\\/g, '').split('|')[0];
}

async function launchBrowserContext(userDataDir: string, log: LogFn): Promise<BrowserContext> {
  const baseOptions = {
    headless: false,
    viewport: null,
    args: ['--start-maximized']
  };

  for (const channel of ['chrome', 'msedge'] as const) {
    try {
      log('info', `尝试使用系统浏览器：${channel}`);
      return await chromium.launchPersistentContext(userDataDir, {
        ...baseOptions,
        channel
      });
    } catch {
      log('warning', `未能启动系统浏览器：${channel}`);
    }
  }

  try {
    log('info', '尝试使用 Playwright 自带 Chromium');
    return await chromium.launchPersistentContext(userDataDir, baseOptions);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`无法启动浏览器。请安装 Chrome/Edge，或运行 npx playwright install chromium。原始错误：${message}`);
  }
}
