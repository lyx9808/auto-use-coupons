import type { OrderRequest } from './order-request';

export type OrderJobStatus = 'queued' | 'running' | 'waiting_for_user' | 'ready_to_pay' | 'failed';
export type OrderJobLogLevel = 'info' | 'success' | 'warning' | 'error';

export interface OrderJobLog {
  at: string;
  level: OrderJobLogLevel;
  message: string;
}

export interface OrderJob {
  id: string;
  request: OrderRequest;
  status: OrderJobStatus;
  createdAt: string;
  updatedAt: string;
  logs: OrderJobLog[];
  error?: string;
}
