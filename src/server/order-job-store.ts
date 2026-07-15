import type { OrderRequest } from '../shared/order-request';
import type { OrderJob, OrderJobLogLevel } from '../shared/order-job';

type Clock = () => Date;

export class OrderJobStore {
  private readonly jobs = new Map<string, OrderJob>();

  constructor(private readonly now: Clock = () => new Date()) {}

  create(request: OrderRequest): OrderJob {
    const at = this.timestamp();
    const job: OrderJob = {
      id: crypto.randomUUID(),
      request,
      status: 'queued',
      createdAt: at,
      updatedAt: at,
      logs: [
        {
          at,
          level: 'info',
          message: '任务已创建，等待浏览器启动'
        }
      ]
    };

    this.jobs.set(job.id, job);
    return this.clone(job);
  }

  get(id: string): OrderJob | undefined {
    const job = this.jobs.get(id);
    return job ? this.clone(job) : undefined;
  }

  list(): OrderJob[] {
    return [...this.jobs.values()].map((job) => this.clone(job));
  }

  update(id: string, patch: Partial<Pick<OrderJob, 'status' | 'error'>>): OrderJob | undefined {
    const job = this.jobs.get(id);
    if (!job) {
      return undefined;
    }

    Object.assign(job, patch, { updatedAt: this.timestamp() });
    return this.clone(job);
  }

  appendLog(id: string, level: OrderJobLogLevel, message: string): OrderJob | undefined {
    const job = this.jobs.get(id);
    if (!job) {
      return undefined;
    }

    job.logs.push({
      at: this.timestamp(),
      level,
      message
    });
    return this.clone(job);
  }

  private timestamp(): string {
    return this.now().toISOString();
  }

  private clone(job: OrderJob): OrderJob {
    return {
      ...job,
      logs: job.logs.map((log) => ({ ...log })),
      request: { ...job.request }
    };
  }
}
