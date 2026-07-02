import { FileDown, Filter, Plus, Search, Upload } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Awaitable, LabelOpsService, TaskRow } from '../services/labelopsService';
import type { CreateDatasetInput, ImportResult, LabelOpsSnapshot, ReviewDecision, Score, TaskStatus } from '../types/domain';
import { DonutChart, ScoreBars, TrendChart } from './Charts';

type AdminProps = {
  page: string;
  snapshot: LabelOpsSnapshot;
  service: LabelOpsService;
  onSnapshotChange: (snapshot?: Awaitable<LabelOpsSnapshot>) => Promise<void>;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
};

type AdminActionHandlers = {
  onCreateDataset: () => void;
  onImportJsonl: (datasetId?: string) => void;
  onDeleteDataset: (datasetId: string) => void;
};

type AdminModalState =
  | { type: 'none' }
  | { type: 'create-dataset' }
  | { type: 'import-jsonl'; datasetId: string; datasetName: string; result?: ImportResult }
  | { type: 'delete-dataset'; datasetId: string; datasetName: string; taskCount: number };

const statusText: Record<TaskStatus, string> = {
  unlabeled: '未标注',
  labeled: '待复审',
  reviewed: '已通过',
  rejected: '已驳回'
};

export function AdminViews(props: AdminProps) {
  const [modal, setModal] = useState<AdminModalState>({ type: 'none' });
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  function closeModal(): void {
    if (modalBusy) return;
    setModal({ type: 'none' });
    setModalError(null);
  }

  const actions: AdminActionHandlers = {
    onCreateDataset: () => {
      setModalError(null);
      setModal({ type: 'create-dataset' });
    },
    onImportJsonl: (datasetId) => {
      const dataset = props.snapshot.datasets.find((item) => item.id === datasetId);
      setModalError(null);
      setModal({
        type: 'import-jsonl',
        datasetId: dataset?.id ?? '',
        datasetName: dataset?.name ?? '',
        result: dataset ? undefined : { imported: 0, errors: [{ line: 0, message: '请先创建或选择数据集' }] }
      });
    },
    onDeleteDataset: (datasetId) => {
      const dataset = props.snapshot.datasets.find((item) => item.id === datasetId);
      if (!dataset) return;
      const taskCount = props.snapshot.tasks.filter((task) => task.datasetId === datasetId).length || dataset.taskCount;
      setModalError(null);
      setModal({ type: 'delete-dataset', datasetId: dataset.id, datasetName: dataset.name, taskCount });
    }
  };

  async function submitCreateDataset(input: CreateDatasetInput): Promise<void> {
    setModalBusy(true);
    setModalError(null);
    try {
      await props.onSnapshotChange(props.service.createDataset(input));
      props.onNotify?.('数据集创建成功', 'success');
      setModal({ type: 'none' });
    } catch (error) {
      const message = toErrorMessage(error);
      setModalError(message);
      props.onNotify?.(message, 'error');
    } finally {
      setModalBusy(false);
    }
  }

  async function submitJsonlImport(jsonlText: string): Promise<void> {
    if (modal.type !== 'import-jsonl' || !modal.datasetId) return;

    setModalBusy(true);
    setModalError(null);
    try {
      const outcome = await props.service.importTasks({ datasetId: modal.datasetId, jsonlText });
      await props.onSnapshotChange(outcome.snapshot);
      setModal((current) => current.type === 'import-jsonl' ? { ...current, result: outcome.result } : current);
      props.onNotify?.(
        `导入完成：成功 ${outcome.result.imported} 行，错误 ${outcome.result.errors?.length ?? 0} 行`,
        outcome.result.errors?.length ? 'info' : 'success'
      );
    } catch (error) {
      const message = toErrorMessage(error);
      setModalError(message);
      props.onNotify?.(message, 'error');
    } finally {
      setModalBusy(false);
    }
  }

  async function confirmDatasetDelete(): Promise<void> {
    if (modal.type !== 'delete-dataset') return;

    setModalBusy(true);
    setModalError(null);
    try {
      await props.onSnapshotChange(props.service.deleteDataset(modal.datasetId));
      props.onNotify?.(`已删除数据集：${modal.datasetName}`, 'success');
      setModal({ type: 'none' });
    } catch (error) {
      const message = toErrorMessage(error);
      setModalError(message);
      props.onNotify?.(message, 'error');
    } finally {
      setModalBusy(false);
    }
  }

  let view;
  if (props.page === 'datasets') view = <DatasetManagement {...props} actions={actions} />;
  else if (props.page === 'tasks') view = <TaskCenter {...props} />;
  else if (props.page === 'quality') view = <QualityDashboard {...props} />;
  else if (props.page === 'export') view = <ExportCenter {...props} />;
  else view = <AdminDashboard {...props} actions={actions} />;

  return (
    <>
      {view}
      <AdminModalHost
        modal={modal}
        busy={modalBusy}
        error={modalError}
        onClose={closeModal}
        onCreateDataset={submitCreateDataset}
        onImportJsonl={submitJsonlImport}
        onConfirmDelete={confirmDatasetDelete}
      />
    </>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className={`stat-card ${tone ?? ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>实时统计</small>
    </div>
  );
}

function AdminDashboard({ snapshot, service, actions }: AdminProps & { actions: AdminActionHandlers }) {
  const stats = service.getStats();
  const recentRows = service.getTaskRows(snapshot.tasks.slice(0, 6));
  const firstDatasetId = snapshot.datasets[0]?.id;

  return (
    <div className="page-stack">
      <div className="hero-strip">
        <div>
          <h2>平台任务总览</h2>
          <p>聚合数据集、标注、复审和导出进度，帮助运营团队快速判断任务健康度。</p>
        </div>
        <button
          className="primary-btn"
          disabled={!firstDatasetId}
          onClick={() => actions.onImportJsonl(firstDatasetId)}
        >
          <Upload size={16} />导入 JSONL
        </button>
      </div>
      <div className="stats-grid">
        <StatCard label="总任务数" value={stats.totalTasks} tone="blue-top" />
        <StatCard label="未标注" value={stats.statusCounts.unlabeled} tone="gray-top" />
        <StatCard label="待复审" value={stats.statusCounts.labeled} tone="cyan-top" />
        <StatCard label="已通过" value={stats.statusCounts.reviewed} tone="green-top" />
        <StatCard label="已驳回" value={stats.statusCounts.rejected} tone="red-top" />
        <StatCard label="平均分" value={stats.averageScore} tone="amber-top" />
      </div>
      <div className="chart-grid">
        <TrendChart />
        <DonutChart stats={stats} />
        <ScoreBars stats={stats} />
        <div className="chart-card span-2">
          <div className="section-title">最近任务列表</div>
          <TaskTable rows={recentRows} compact />
        </div>
      </div>
    </div>
  );
}

function DatasetManagement({ snapshot, service, actions, onNotify }: AdminProps & { actions: AdminActionHandlers }) {
  const [query, setQuery] = useState('');
  const datasets = snapshot.datasets.filter((dataset) =>
    `${dataset.name} ${dataset.description}`.toLowerCase().includes(query.toLowerCase())
  );

  async function downloadDataset(datasetId: string): Promise<void> {
    try {
      await downloadDatasetJsonl(datasetId, service);
      onNotify?.('reviewed JSONL 下载已开始', 'success');
    } catch (error) {
      onNotify?.(toErrorMessage(error), 'error');
    }
  }

  return (
    <div className="page-stack">
      <div className="toolbar-card">
        <div className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索数据集名称、描述、标签" /></div>
        <button className="ghost-btn" onClick={actions.onCreateDataset}><Plus size={16} />新建数据集</button>
        <button
          className="primary-btn"
          disabled={!snapshot.datasets[0]}
          onClick={() => actions.onImportJsonl(snapshot.datasets[0]?.id)}
        >
          <Upload size={16} />导入 JSONL
        </button>
      </div>
      <div className="stats-grid four">
        <StatCard label="数据集总数" value={snapshot.datasets.length} tone="blue-top" />
        <StatCard label="样本总量" value={snapshot.datasets.reduce((sum, item) => sum + item.taskCount, 0)} tone="green-top" />
        <StatCard label="导入中" value={1} tone="amber-top" />
        <StatCard label="本周新增" value={2} tone="cyan-top" />
      </div>
      <div className="data-card">
        {datasets.length === 0 ? (
          <div className="empty-state compact">
            <strong>暂无匹配的数据集</strong>
            <p>可以新建数据集，或清空搜索条件后查看已有数据。</p>
            <button className="primary-btn" onClick={actions.onCreateDataset}>新建数据集</button>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr><th>数据集名称</th><th>描述</th><th>任务数</th><th>创建时间</th><th>状态</th><th>操作</th></tr>
              </thead>
              <tbody>
                {datasets.map((dataset) => (
                  <tr key={dataset.id}>
                    <td><strong>{dataset.name}</strong></td>
                    <td>{dataset.description}</td>
                    <td>{dataset.taskCount}</td>
                    <td>{dataset.createdAt}</td>
                    <td><span className="badge status-reviewed">已就绪</span></td>
                    <td className="actions">
                      <button onClick={() => setQuery(dataset.name)}>进入</button>
                      <button onClick={() => actions.onImportJsonl(dataset.id)}>导入</button>
                      <button onClick={() => void downloadDataset(dataset.id)}>导出</button>
                      <button onClick={() => actions.onDeleteDataset(dataset.id)}>删除</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function TaskCenter({ snapshot, service }: AdminProps) {
  const [status, setStatus] = useState<TaskStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [datasetId, setDatasetId] = useState('all');
  const [assignedTo, setAssignedTo] = useState('all');
  const [score, setScore] = useState<Score | 'all'>('all');
  const [reviewDecision, setReviewDecision] = useState<ReviewDecision | 'all'>('all');
  const assigneeOptions = Array.from(
    new Set(snapshot.tasks.map((task) => task.assignedTo.trim()).filter(Boolean))
  ).sort();
  const filtered = snapshot.tasks.filter((task) => {
    const row = service.getTaskRows([task])[0];
    const matchesStatus = status === 'all' || task.status === status;
    const matchesDataset = datasetId === 'all' || task.datasetId === datasetId;
    const matchesAssignee = assignedTo === 'all' || task.assignedTo === assignedTo;
    const matchesScore = score === 'all' || row.latestAnnotation?.score === score;
    const matchesDecision = reviewDecision === 'all' || row.latestReview?.decision === reviewDecision;
    const haystack = [
      task.input,
      task.modelAnswer,
      task.assignedTo,
      row.latestAnnotation?.comment ?? '',
      row.latestReview?.comment ?? ''
    ].join(' ').toLowerCase();
    return (
      matchesStatus &&
      matchesDataset &&
      matchesAssignee &&
      matchesScore &&
      matchesDecision &&
      haystack.includes(query.toLowerCase())
    );
  });
  const pageRows = service.getTaskRows(filtered.slice((page - 1) * 8, page * 8));

  function resetAdvancedFilters(): void {
    setDatasetId('all');
    setAssignedTo('all');
    setScore('all');
    setReviewDecision('all');
    setPage(1);
  }

  function clearTaskFilters(): void {
    setStatus('all');
    setQuery('');
    resetAdvancedFilters();
  }

  return (
    <div className="page-stack">
      <div className="toolbar-card">
        <div className="search-box"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="搜索 input / modelAnswer / comment" /></div>
        <select value={status} onChange={(event) => { setStatus(event.target.value as TaskStatus | 'all'); setPage(1); }}>
          <option value="all">全部状态</option>
          <option value="unlabeled">unlabeled</option>
          <option value="labeled">labeled</option>
          <option value="reviewed">reviewed</option>
          <option value="rejected">rejected</option>
        </select>
        <button className="ghost-btn" onClick={() => setAdvancedOpen((value) => !value)} aria-expanded={advancedOpen}>
          <Filter size={16} />{advancedOpen ? '收起筛选' : '高级筛选'}
        </button>
      </div>
      {advancedOpen && (
        <div className="advanced-filter-panel">
          <label>
            <span>数据集</span>
            <select value={datasetId} onChange={(event) => { setDatasetId(event.target.value); setPage(1); }}>
              <option value="all">全部数据集</option>
              {snapshot.datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>{dataset.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>负责人</span>
            <select value={assignedTo} onChange={(event) => { setAssignedTo(event.target.value); setPage(1); }}>
              <option value="all">全部负责人</option>
              {assigneeOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>最新分数</span>
            <select value={score} onChange={(event) => { setScore(event.target.value === 'all' ? 'all' : Number(event.target.value) as Score); setPage(1); }}>
              <option value="all">全部分数</option>
              <option value={1}>1</option>
              <option value={0}>0</option>
              <option value={-1}>-1</option>
            </select>
          </label>
          <label>
            <span>复审决策</span>
            <select value={reviewDecision} onChange={(event) => { setReviewDecision(event.target.value as ReviewDecision | 'all'); setPage(1); }}>
              <option value="all">全部决策</option>
              <option value="approve">approve</option>
              <option value="reject">reject</option>
              <option value="needs_fix">needs_fix</option>
            </select>
          </label>
          <button className="ghost-btn" onClick={resetAdvancedFilters}>重置</button>
        </div>
      )}
      <div className="data-card">
        {filtered.length === 0 ? (
          <div className="empty-state compact">
            <strong>当前筛选条件没有任务</strong>
            <p>可以重置筛选条件，或先在数据集管理中导入 JSONL 任务。</p>
            <button className="ghost-btn" onClick={clearTaskFilters}>重置筛选</button>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <TaskTable rows={pageRows} />
            </div>
            <div className="pagination">
              <span>共 {filtered.length} 条，当前第 {page} 页</span>
              <button disabled={page === 1} onClick={() => setPage((value) => value - 1)}>上一页</button>
              <button disabled={page * 8 >= filtered.length} onClick={() => setPage((value) => value + 1)}>下一页</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function QualityDashboard({ service }: AdminProps) {
  const stats = service.getStats();
  const annotators = Object.entries(stats.annotatorCounts);

  return (
    <div className="page-stack">
      <div className="stats-grid">
        <StatCard label="总任务数" value={stats.totalTasks} tone="blue-top" />
        <StatCard label="平均分" value={stats.averageScore} tone="green-top" />
        <StatCard label="通过率" value={`${stats.passRate}%`} tone="cyan-top" />
        <StatCard label="Reject 比例" value={`${stats.rejectRate}%`} tone="red-top" />
      </div>
      <div className="chart-grid">
        <DonutChart stats={stats} />
        <ScoreBars stats={stats} />
        <div className="chart-card span-2">
          <div className="section-title">标注员完成数量</div>
          {annotators.map(([name, count]) => (
            <div className="bar-row" key={name}>
              <span>{name}</span>
              <div className="bar-track"><div className="bar-fill blue" style={{ width: `${count * 18}%` }} /></div>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExportCenter({ snapshot, service, onNotify }: AdminProps) {
  const [datasetId, setDatasetId] = useState(snapshot.datasets[0]?.id ?? '');
  const [jsonl, setJsonl] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (datasetId && snapshot.datasets.some((dataset) => dataset.id === datasetId)) return;
    setDatasetId(snapshot.datasets[0]?.id ?? '');
  }, [datasetId, snapshot.datasets]);

  useEffect(() => {
    let cancelled = false;

    async function loadJsonl() {
      if (!datasetId) {
        setJsonl('');
        setExportError(null);
        return;
      }

      setLoading(true);
      setExportError(null);
      try {
        const value = await service.buildReviewedJsonl(datasetId);
        if (!cancelled) setJsonl(value);
      } catch (error) {
        if (!cancelled) {
          setJsonl('');
          setExportError(toErrorMessage(error));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadJsonl();

    return () => {
      cancelled = true;
    };
  }, [service, snapshot, datasetId]);

  async function downloadJsonl() {
    if (!datasetId) return;

    setLoading(true);
    setExportError(null);
    try {
      const value = jsonl || await service.buildReviewedJsonl(datasetId);
      downloadJsonlFile(value, `labelops-${datasetId}-reviewed.jsonl`);
      onNotify?.('reviewed JSONL 下载已开始', 'success');
    } catch (error) {
      const message = toErrorMessage(error);
      setExportError(message);
      onNotify?.(message, 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="export-layout">
        <div className="data-card">
          <div className="section-title">导出配置</div>
          <label className="field-label">选择数据集</label>
          <select value={datasetId} onChange={(event) => setDatasetId(event.target.value)}>
            {snapshot.datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.name}</option>)}
          </select>
          <div className="check-row"><input type="checkbox" checked readOnly />仅导出 reviewed 任务</div>
          <button className="primary-btn" onClick={() => void downloadJsonl()} disabled={loading || !datasetId}>
            <FileDown size={16} />下载 JSONL
          </button>
        </div>
        <div className="data-card">
          <div className="section-title">字段预览</div>
          <div className="field-chips">
            {['input', 'referenceAnswer', 'modelAnswer', 'score', 'annotationComment', 'reviewDecision', 'reviewComment'].map((field) => <span key={field}>{field}</span>)}
          </div>
          <pre className="json-preview">{loading ? '正在生成 JSONL...' : exportError ?? (jsonl || '当前数据集暂无 reviewed 数据')}</pre>
        </div>
      </div>
    </div>
  );
}

function AdminModalHost({
  modal,
  busy,
  error,
  onClose,
  onCreateDataset,
  onImportJsonl,
  onConfirmDelete
}: {
  modal: AdminModalState;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreateDataset: (input: CreateDatasetInput) => Promise<void>;
  onImportJsonl: (jsonlText: string) => Promise<void>;
  onConfirmDelete: () => Promise<void>;
}) {
  if (modal.type === 'none') return null;

  if (modal.type === 'create-dataset') {
    return (
      <CreateDatasetModal
        busy={busy}
        error={error}
        onClose={onClose}
        onSubmit={onCreateDataset}
      />
    );
  }

  if (modal.type === 'import-jsonl') {
    return (
      <ImportJsonlModal
        modal={modal}
        busy={busy}
        error={error}
        onClose={onClose}
        onSubmit={onImportJsonl}
      />
    );
  }

  return (
    <DeleteDatasetModal
      modal={modal}
      busy={busy}
      error={error}
      onClose={onClose}
      onConfirm={onConfirmDelete}
    />
  );
}

function ModalShell({
  title,
  children,
  footer,
  onClose
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="关闭弹窗">×</button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">{footer}</div>
      </section>
    </div>
  );
}

function ModalError({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="modal-error">{error}</div>;
}

function CreateDatasetModal({
  busy,
  error,
  onClose,
  onSubmit
}: {
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateDatasetInput) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const canSubmit = name.trim().length > 0 && !busy;
  const showNameError = name.length > 0 && name.trim().length === 0;

  function submit(): void {
    if (!canSubmit) return;
    void onSubmit({ name: name.trim(), description: description.trim() });
  }

  return (
    <ModalShell
      title="新建数据集"
      onClose={onClose}
      footer={(
        <>
          <button className="ghost-btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="primary-btn" onClick={submit} disabled={!canSubmit}>{busy ? '创建中...' : '创建'}</button>
        </>
      )}
    >
      <label className="modal-field">
        <span>数据集名称</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例如：客服问答质检集"
          aria-invalid={showNameError}
          required
          autoFocus
        />
      </label>
      {showNameError && <p className="field-error">请输入数据集名称</p>}
      <label className="modal-field">
        <span>描述</span>
        <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="用于说明数据来源、任务目标或验收范围" />
      </label>
      <ModalError error={error} />
    </ModalShell>
  );
}

function ImportJsonlModal({
  modal,
  busy,
  error,
  onClose,
  onSubmit
}: {
  modal: Extract<AdminModalState, { type: 'import-jsonl' }>;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (jsonlText: string) => Promise<void>;
}) {
  const [jsonlText, setJsonlText] = useState('');
  const canSubmit = modal.datasetId.length > 0 && jsonlText.trim().length > 0 && !busy;
  const errors = modal.result?.errors ?? [];
  const lineCount = jsonlText.split(/\r?\n/).filter((line) => line.trim().length > 0).length;

  function submit(): void {
    if (!canSubmit) return;
    void onSubmit(jsonlText);
  }

  return (
    <ModalShell
      title="导入 JSONL"
      onClose={onClose}
      footer={(
        <>
          <button className="ghost-btn" onClick={onClose} disabled={busy}>关闭</button>
          <button className="primary-btn" onClick={submit} disabled={!canSubmit}>{busy ? '导入中...' : '导入 JSONL'}</button>
        </>
      )}
    >
      <div className="modal-summary">
        <span>目标数据集</span>
        <strong>{modal.datasetName || '未选择数据集'}</strong>
      </div>
      <label className="modal-field">
        <span>JSONL 内容</span>
        <textarea
          className="jsonl-input"
          value={jsonlText}
          onChange={(event) => setJsonlText(event.target.value)}
          placeholder='{"input":"用户问题","referenceAnswer":"参考答案","modelAnswer":"模型答案"}'
          disabled={!modal.datasetId}
        />
      </label>
      {lineCount > 0 && <p className="modal-muted">待导入 {lineCount} 行 JSONL。</p>}
      {modal.result && (
        <div className={`import-result ${errors.length > 0 ? 'warning' : 'success'}`}>
          <div><strong>导入结果</strong><span>imported: {modal.result.imported}</span></div>
          {errors.length > 0 ? (
            <ul>
              {errors.map((item) => (
                <li key={`${item.line}-${item.message}`}>{item.line > 0 ? `第 ${item.line} 行：` : ''}{item.message}</li>
              ))}
            </ul>
          ) : (
            <p>没有错误行</p>
          )}
        </div>
      )}
      <ModalError error={error} />
    </ModalShell>
  );
}

function DeleteDatasetModal({
  modal,
  busy,
  error,
  onClose,
  onConfirm
}: {
  modal: Extract<AdminModalState, { type: 'delete-dataset' }>;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <ModalShell
      title="删除数据集"
      onClose={onClose}
      footer={(
        <>
          <button className="ghost-btn" onClick={onClose} disabled={busy}>取消</button>
          <button className="danger-btn" onClick={() => void onConfirm()} disabled={busy}>{busy ? '删除中...' : '确认删除'}</button>
        </>
      )}
    >
      <p className="danger-copy">确认删除数据集“{modal.datasetName}”？</p>
      <div className="danger-summary">
        <strong>{modal.datasetName}</strong>
        <span>{modal.taskCount} 个关联任务</span>
      </div>
      <p className="modal-muted">所有关联任务、标注和复审记录将被一并删除。</p>
      <ModalError error={error} />
    </ModalShell>
  );
}

async function downloadDatasetJsonl(datasetId: string, service: LabelOpsService): Promise<void> {
  const jsonl = await service.buildReviewedJsonl(datasetId);
  downloadJsonlFile(jsonl, `labelops-${datasetId}-reviewed.jsonl`);
}

function downloadJsonlFile(jsonl: string, fileName: string): void {
  const blob = new Blob([jsonl], { type: 'application/jsonl;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '未知错误';
}

function TaskTable({ rows, compact = false }: { rows: TaskRow[]; compact?: boolean }) {
  return (
    <table className={compact ? 'compact-table' : ''}>
      <thead>
        <tr><th>任务</th><th>状态</th><th>最新分数</th><th>复审决策</th><th>更新时间</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td><strong>{row.id}</strong><p>{row.input}</p></td>
            <td><span className={`badge status-${row.status}`}>{statusText[row.status]}</span></td>
            <td>{row.latestAnnotation ? <span className={`score-pill score-${row.latestAnnotation.score}`}>{row.latestAnnotation.score}</span> : '-'}</td>
            <td>{row.latestReview?.decision ?? '-'}</td>
            <td>{row.updatedAt}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
