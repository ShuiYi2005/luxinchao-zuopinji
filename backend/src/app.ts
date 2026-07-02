import cors from 'cors';
import express, { type Express } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { datasetRouter } from './routers/datasets.js';
import { taskRouter } from './routers/tasks.js';
import { annotationRouter } from './routers/annotations.js';
import { reviewRouter } from './routers/reviews.js';
import { statsRouter } from './routers/stats.js';
import { exportRouter } from './routers/exports.js';
import { errorHandler } from './middleware/error-handler.js';
import { parseIdentity } from './middleware/role-guard.js';

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);

export const app: Express = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(parseIdentity);

app.use('/api/datasets', datasetRouter);
app.use('/api/tasks', taskRouter);
app.use('/api/annotations', annotationRouter);
app.use('/api/reviews', reviewRouter);
app.use('/api/stats', statsRouter);
app.use('/api/exports', exportRouter);

if (process.env.NODE_ENV === 'production') {
  const staticRoot = path.resolve(currentDir, '../../frontend/dist');
  app.use(express.static(staticRoot));
  app.get('*', (_req, res): void => {
    res.sendFile(path.join(staticRoot, 'index.html'));
  });
}

app.use(errorHandler);
