import { Router } from 'express';
import { AppError } from '../middleware/error-handler.js';
import { requireRole } from '../middleware/role-guard.js';
import { importJsonlSchema, taskQuerySchema } from '../schemas/task.schema.js';
import { getTaskDetail, importTasksFromJsonl, listTasks } from '../services/task.service.js';

export const taskRouter = Router();

taskRouter.get('/', async (req, res, next): Promise<void> => {
  try {
    const parsed = taskQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, '参数校验失败', parsed.error.flatten());
    }

    res.json(await listTasks(parsed.data));
  } catch (error) {
    next(error);
  }
});

taskRouter.get('/:id', async (req, res, next): Promise<void> => {
  try {
    res.json(await getTaskDetail(req.params.id));
  } catch (error) {
    next(error);
  }
});

taskRouter.post('/import-jsonl', requireRole('admin'), async (req, res, next): Promise<void> => {
  try {
    const parsed = importJsonlSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, '参数校验失败', parsed.error.flatten());
    }

    const result = await importTasksFromJsonl(parsed.data);
    res.status(result.errors === undefined ? 201 : 200).json(result);
  } catch (error) {
    next(error);
  }
});
