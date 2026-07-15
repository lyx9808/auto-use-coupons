import { AlertTriangle, CheckCircle2, Clock3, Loader2, Play, ShoppingCart, Ticket } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { OrderJob, OrderJobStatus } from '../shared/order-job';

interface FormState {
  shopUrl: string;
  coupon: string;
  orderCount: number;
  contact: string;
  securityCode: string;
  purchaseQuantity: number;
  useCoupon: boolean;
}

const DEFAULT_FORM: FormState = {
  shopUrl: '',
  coupon: '',
  orderCount: 1,
  contact: '',
  securityCode: '',
  purchaseQuantity: 1,
  useCoupon: true
};

const STATUS_TEXT: Record<OrderJobStatus, string> = {
  queued: '排队中',
  running: '运行中',
  waiting_for_user: '等待人工',
  ready_to_pay: '待支付',
  failed: '失败'
};

const ACTIVE_STATUSES = new Set<OrderJobStatus>(['queued', 'running']);

export function App() {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [job, setJob] = useState<OrderJob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadDefaults();
  }, []);

  const canSubmit = useMemo(() => {
    const hasCoupon = !form.useCoupon || form.coupon.trim().length > 0;
    return (
      form.shopUrl.trim().length > 0 &&
      form.contact.trim().length > 0 &&
      hasCoupon &&
      form.orderCount > 0 &&
      form.purchaseQuantity > 0
    );
  }, [form]);

  useEffect(() => {
    if (!job || !ACTIVE_STATUSES.has(job.status)) {
      return;
    }

    const timer = window.setInterval(() => {
      void refreshJob(job.id);
    }, 1200);

    return () => window.clearInterval(timer);
  }, [job?.id, job?.status]);

  async function refreshJob(jobId: string) {
    const response = await fetch(`/api/orders/${jobId}`);
    if (!response.ok) {
      return;
    }

    const payload = (await response.json()) as { job: OrderJob };
    setJob(payload.job);
  }

  async function loadDefaults() {
    try {
      const response = await fetch('/api/defaults');
      if (!response.ok) {
        return;
      }

      const payload = (await response.json()) as {
        defaults?: {
          contact?: string;
          securityCode?: string;
        };
      };

      setForm((current) => ({
        ...current,
        contact: current.contact || payload.defaults?.contact || '',
        securityCode: current.securityCode || payload.defaults?.securityCode || ''
      }));
    } catch {
      // Defaults are optional; startup should not fail when the config cannot be read.
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/orders/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(form)
      });
      const payload = (await response.json()) as { job?: OrderJob; error?: string };

      if (!response.ok || !payload.job) {
        throw new Error(payload.error ?? '创建任务失败');
      }

      setJob(payload.job);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '创建任务失败');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="titlebar">
          <div>
            <p className="eyebrow">本地自动化</p>
            <h1>链动小铺优惠券下单助手</h1>
          </div>
          <div className="status-chip" data-status={job?.status ?? 'idle'}>
            {job ? STATUS_TEXT[job.status] : '未开始'}
          </div>
        </header>

        <div className="content-grid">
          <form className="panel order-form" onSubmit={handleSubmit}>
            <div className="panel-title">
              <ShoppingCart size={18} aria-hidden="true" />
              <h2>下单参数</h2>
            </div>

            <label className="field">
              <span>链动小铺地址</span>
              <input
                value={form.shopUrl}
                onChange={(event) => setForm((current) => ({ ...current, shopUrl: event.target.value }))}
                placeholder="https://..."
                autoComplete="off"
              />
            </label>

            <label className="check-field">
              <input
                type="checkbox"
                checked={form.useCoupon}
                onChange={(event) => setForm((current) => ({ ...current, useCoupon: event.target.checked }))}
              />
              <span>使用优惠券</span>
            </label>

            <label className="field">
              <span>优惠券池</span>
              <textarea
                value={form.coupon}
                disabled={!form.useCoupon}
                onChange={(event) => setForm((current) => ({ ...current, coupon: event.target.value }))}
                placeholder="可粘贴多张优惠券，系统会忽略“未使用 / 否 / -”等状态列"
                autoComplete="off"
              />
            </label>

            <label className="field compact-field">
              <span>创建订单数</span>
              <input
                type="number"
                min={1}
                max={99}
                value={form.orderCount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, orderCount: Number(event.target.value) }))
                }
              />
            </label>

            <label className="field">
              <span>联系方式</span>
              <input
                value={form.contact}
                onChange={(event) => setForm((current) => ({ ...current, contact: event.target.value }))}
                placeholder="手机号、邮箱或其他可查询订单的信息"
                autoComplete="off"
              />
            </label>

            <label className="field">
              <span>安全码</span>
              <input
                value={form.securityCode}
                onChange={(event) => setForm((current) => ({ ...current, securityCode: event.target.value }))}
                placeholder="部分商品需要安全密码；没有则留空"
                autoComplete="off"
              />
            </label>

            <label className="field compact-field">
              <span>购买数量</span>
              <input
                type="number"
                min={1}
                max={99}
                value={form.purchaseQuantity}
                onChange={(event) =>
                  setForm((current) => ({ ...current, purchaseQuantity: Number(event.target.value) }))
                }
              />
            </label>

            {error ? (
              <div className="message error-message">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <button className="primary-button" disabled={!canSubmit || isSubmitting} type="submit">
              {isSubmitting ? <Loader2 className="spin" size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
              <span>{isSubmitting ? '启动中' : '开始下单'}</span>
            </button>
          </form>

          <section className="panel run-panel">
            <div className="panel-title">
              <Ticket size={18} aria-hidden="true" />
              <h2>任务状态</h2>
            </div>

            {job ? <JobSummary job={job} /> : <EmptyState />}
          </section>
        </div>
      </section>
    </main>
  );
}

function JobSummary({ job }: { job: OrderJob }) {
  const Icon = job.status === 'ready_to_pay' ? CheckCircle2 : job.status === 'failed' ? AlertTriangle : Clock3;

  return (
    <div className="job-summary">
      <div className="job-meta">
        <div className="job-state">
          <Icon size={18} aria-hidden="true" />
          <span>{STATUS_TEXT[job.status]}</span>
        </div>
        <code>{job.id}</code>
      </div>

      <dl className="request-grid">
        <div>
          <dt>小铺地址</dt>
          <dd>{job.request.shopUrl}</dd>
        </div>
        <div>
          <dt>优惠券</dt>
          <dd>{job.request.useCoupon ? `${job.request.coupons.length} 张` : '未使用'}</dd>
        </div>
        <div>
          <dt>订单数</dt>
          <dd>{job.request.orderCount}</dd>
        </div>
        <div>
          <dt>联系方式</dt>
          <dd>{job.request.contact}</dd>
        </div>
        <div>
          <dt>安全码</dt>
          <dd>{job.request.securityCode ? '已填写' : '未填写'}</dd>
        </div>
        <div>
          <dt>购买数量</dt>
          <dd>{job.request.purchaseQuantity}</dd>
        </div>
      </dl>

      <ol className="log-list">
        {job.logs.map((log) => (
          <li key={`${log.at}-${log.message}`} data-level={log.level}>
            <time>{formatTime(log.at)}</time>
            <span>{log.message}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="empty-state">
      <Clock3 size={24} aria-hidden="true" />
      <span>等待创建任务</span>
    </div>
  );
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(new Date(value));
}
