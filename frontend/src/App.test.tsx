import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import App, { formatTopbarDate } from './App';
import { createMockLabelOpsService, type LabelOpsService } from './services/labelopsService';
import type { LabelOpsSnapshot } from './types/domain';

describe('App role navigation', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('switches navigation and main workspace when the role changes', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('button', { name: '仪表盘' })).toBeInTheDocument();
    expect(screen.getByText('平台任务总览')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('角色切换'), 'annotator');

    expect(screen.getByRole('button', { name: '标注工作台' })).toBeInTheDocument();
    expect(screen.getByText('样本内容区')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导出中心' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('角色切换'), 'reviewer');

    expect(screen.getByRole('button', { name: '复审工作台' })).toBeInTheDocument();
    expect(screen.getByText('样本与标注结果')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '数据集管理' })).not.toBeInTheDocument();
  });

  it('formats the topbar date from the current runtime date', () => {
    expect(formatTopbarDate(new Date('2026-07-01T12:00:00+08:00'))).toBe('2026-07-01 Wed');
  });

  it('labels the role switch as demo identity mode and persists the selected role', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    expect(await screen.findByText('Demo 身份模拟')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox'), 'reviewer');
    expect(window.localStorage.getItem('labelops-role')).toBe('reviewer');

    unmount();
    render(<App />);

    expect((await screen.findByRole('combobox') as HTMLSelectElement).value).toBe('reviewer');
  });
});

describe('App async loading', () => {
  it('loads snapshot asynchronously before rendering role views', async () => {
    const service = createDeferredService();
    render(<App service={service} />);

    expect(screen.getByText('正在加载 LabelOps 数据')).toBeInTheDocument();

    service.resolve();

    expect(await screen.findByText('平台任务总览')).toBeInTheDocument();
  });
});

function createDeferredService(): LabelOpsService & { resolve: () => void } {
  const service = createMockLabelOpsService();
  let resolveReload: (snapshot: LabelOpsSnapshot) => void = () => undefined;

  return {
    ...service,
    reloadSnapshot: () =>
      new Promise<LabelOpsSnapshot>((resolve) => {
        resolveReload = resolve;
      }),
    resolve: () => resolveReload(service.getSnapshot()),
  };
}
