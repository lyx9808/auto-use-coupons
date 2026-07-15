import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { parseOrderRequest } from '../shared/order-request';
import { readDefaultConfig } from './default-config';
import { OrderJobStore } from './order-job-store';
import { PlaywrightAutomationRunner } from './automation-runner';

const PORT = Number(process.env.PORT ?? 3001);
const app = express();
const store = new OrderJobStore();
const runner = new PlaywrightAutomationRunner(store);

app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_request, response) => {
  response.json({ ok: true });
});

app.get('/api/defaults', (_request, response) => {
  response.json({ defaults: readDefaultConfig() });
});

app.post('/api/orders/start', (request, response, next) => {
  try {
    const orderRequest = parseOrderRequest(request.body);
    const job = store.create(orderRequest);

    response.status(202).json({ job });

    setTimeout(() => {
      void runner.run(job.id);
    }, 0);
  } catch (error) {
    next(error);
  }
});

app.get('/api/orders', (_request, response) => {
  response.json({ jobs: store.list() });
});

app.get('/api/orders/:jobId', (request, response) => {
  const job = store.get(request.params.jobId);
  if (!job) {
    response.status(404).json({ error: '任务不存在' });
    return;
  }

  response.json({ job });
});

const clientDistPath = path.join(process.cwd(), 'dist', 'client');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (request, response, next) => {
    if (request.path.startsWith('/api')) {
      next();
      return;
    }

    response.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : '请求处理失败';
  response.status(400).json({ error: message });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`API server listening on http://127.0.0.1:${PORT}`);
});
