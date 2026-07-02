import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdminViews } from './AdminViews';
import { createMockLabelOpsService } from '../services/labelopsService';
import type { LabelOpsSnapshot } from '../types/domain';

describe('AdminViews productization details', () => {
  it('marks stat card trend copy as live statistics instead of fake yesterday deltas', () => {
    const service = createMockLabelOpsService();

    render(
      <AdminViews
        page="dashboard"
        snapshot={service.getSnapshot()}
        service={service}
        onSnapshotChange={vi.fn()}
      />
    );

    expect(screen.getAllByText('实时统计').length).toBeGreaterThan(0);
    expect(screen.queryByText(/较昨日/)).not.toBeInTheDocument();
  });

  it('shows cascade impact in the dataset delete confirmation modal', async () => {
    const user = userEvent.setup();
    const service = createMockLabelOpsService({
      datasets: [
        { id: 'ds-delete', name: '待删除数据集', description: 'Demo', createdAt: '2026-07-01T00:00:00.000Z', taskCount: 2 },
      ],
      tasks: [
        { id: 'task-1', datasetId: 'ds-delete', input: 'a', referenceAnswer: '', modelAnswer: '', status: 'unlabeled', assignedTo: '', createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
        { id: 'task-2', datasetId: 'ds-delete', input: 'b', referenceAnswer: '', modelAnswer: '', status: 'labeled', assignedTo: '', createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z' },
      ],
      annotations: [
        { id: 'ann-1', taskId: 'task-2', annotator: 'linzhou', score: 1, comment: 'ok', createdAt: '2026-07-01T00:00:00.000Z' },
      ],
      reviews: [],
    });

    render(
      <AdminViews
        page="datasets"
        snapshot={service.getSnapshot()}
        service={service}
        onSnapshotChange={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: '删除' }));

    const dialog = screen.getByRole('dialog', { name: '删除数据集' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getAllByText('待删除数据集').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('2 个关联任务')).toBeInTheDocument();
    expect(within(dialog).getByText('所有关联任务、标注和复审记录将被一并删除。')).toBeInTheDocument();
  });

  it('shows a guided empty state when the task center has no matching rows', () => {
    const emptySnapshot: Partial<LabelOpsSnapshot> = {
      datasets: [],
      tasks: [],
      annotations: [],
      reviews: [],
    };
    const service = createMockLabelOpsService(emptySnapshot);

    render(
      <AdminViews
        page="tasks"
        snapshot={service.getSnapshot()}
        service={service}
        onSnapshotChange={vi.fn()}
      />
    );

    expect(screen.getByText('当前筛选条件没有任务')).toBeInTheDocument();
    expect(screen.getByText('可以重置筛选条件，或先在数据集管理中导入 JSONL 任务。')).toBeInTheDocument();
  });
});
