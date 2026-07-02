import { Router } from 'express';
import { AppError } from '../middleware/error-handler.js';
import { requireRole } from '../middleware/role-guard.js';
import { createDatasetSchema } from '../schemas/dataset.schema.js';
import { createDataset, deleteDataset, listDatasets } from '../services/dataset.service.js';

export const datasetRouter = Router();

datasetRouter.get('/', async (_req, res, next): Promise<void> => {
  try {
    res.json(await listDatasets());
  } catch (error) {
    next(error);
  }
});

datasetRouter.post('/', requireRole('admin'), async (req, res, next): Promise<void> => {
  try {
    const parsed = createDatasetSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, '参数校验失败', parsed.error.flatten());
    }

    res.status(201).json(await createDataset(parsed.data));
  } catch (error) {
    next(error);
  }
});

datasetRouter.delete('/:id', requireRole('admin'), async (req, res, next): Promise<void> => {
  try {
    await deleteDataset(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});
