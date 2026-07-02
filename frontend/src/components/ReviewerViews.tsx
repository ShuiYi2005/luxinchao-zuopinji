import { Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Awaitable, LabelOpsService } from '../services/labelopsService';
import type { LabelOpsSnapshot, ReviewDecision, Score } from '../types/domain';

type ReviewerProps = {
  page: string;
  snapshot: LabelOpsSnapshot;
  service: LabelOpsService;
  username: string;
  onSnapshotChange: (snapshot?: Awaitable<LabelOpsSnapshot>) => Promise<void>;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
};

type ScoreFilter = 'all' | '-1' | '0' | '1';

export function ReviewerViews({ page, snapshot, service, username, onSnapshotChange, onNotify }: ReviewerProps) {
  const [scoreFilter, setScoreFilter] = useState<ScoreFilter>('all');
  const [query, setQuery] = useState('');
  const [decision, setDecision] = useState<ReviewDecision>('approve');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const queue = useMemo(() => {
    return service.getReviewerQueue({
      score: scoreFilter === 'all' ? 'all' : (Number(scoreFilter) as Score),
      keyword: query
    });
  }, [service, snapshot, scoreFilter, query]);
  const [activeId, setActiveId] = useState(queue[0]?.id ?? '');
  const activeTask = queue.find((task) => task.id === activeId) ?? queue[0];
  const annotation = activeTask ? service.getLatestAnnotation(activeTask.id) : undefined;

  async function saveReview() {
    if (!activeTask || submitting) return;

    setSubmitting(true);
    try {
      const nextSnapshot = await service.submitReview({
        taskId: activeTask.id,
        reviewer: username,
        decision,
        comment
      });
      await onSnapshotChange(nextSnapshot);
      onNotify?.('复审已提交，任务状态已更新', 'success');
      const next = service.getReviewerQueue({
        score: scoreFilter === 'all' ? 'all' : (Number(scoreFilter) as Score),
        keyword: query
      }).filter((task) => task.id !== activeTask.id);
      setActiveId(next[0]?.id ?? '');
      setDecision('approve');
      setComment('');
    } catch (error) {
      onNotify?.(toErrorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (page === 'pending' || page === 'quality') {
    return (
      <div className="page-stack">
        <div className="hero-strip">
          <div>
            <h2>{page === 'pending' ? '待复审任务' : '复审质检统计'}</h2>
            <p>待复审 {queue.length} 条，支持按标注分数、标注员和关键词过滤。</p>
          </div>
        </div>
        <div className="task-card-grid">
          {queue.map((task) => (
            <button className="queue-card" key={task.id} onClick={() => setActiveId(task.id)}>
              <strong>{task.id}</strong>
              <span>{task.input}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="workbench reviewer">
      <aside className="workbench-queue">
        <div className="queue-header"><strong>待复审队列</strong><span>{queue.length}</span></div>
        <input className="mini-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索关键词 / 标注员" />
        <select value={scoreFilter} onChange={(event) => setScoreFilter(event.target.value as ScoreFilter)}>
          <option value="all">全部 score</option>
          <option value="-1">score -1</option>
          <option value="0">score 0</option>
          <option value="1">score 1</option>
        </select>
        {queue.map((task) => {
          const taskAnnotation = service.getLatestAnnotation(task.id);
          return (
            <button key={task.id} className={`queue-item ${task.id === activeTask?.id ? 'active' : ''}`} onClick={() => setActiveId(task.id)}>
              <strong>{task.id}</strong>
              <span>{task.input}</span>
              <small>{task.assignedTo} · score {taskAnnotation?.score}</small>
            </button>
          );
        })}
        {queue.length === 0 && (
          <div className="empty-state compact">
            <strong>当前没有待复审任务</strong>
            <p>等待标注员提交 labeled 任务后再复审。</p>
          </div>
        )}
      </aside>
      <main className="sample-pane">
        <div className="pane-header">
          <div>
            <span className="eyebrow">Review Workspace</span>
            <h2>样本与标注结果</h2>
          </div>
          <span className="badge status-labeled">labeled</span>
        </div>
        {activeTask ? (
          <>
            <TextBlock title="Input" text={activeTask.input} />
            <TextBlock title="Reference Answer" text={activeTask.referenceAnswer || '无参考答案'} />
            <TextBlock title="Model Answer" text={activeTask.modelAnswer || '无模型回答'} />
            <section className="text-block annotation-result">
              <div className="section-title">Annotation Result</div>
              <div className="result-grid">
                <span>Score</span><strong className={`score-pill score-${annotation?.score ?? 0}`}>{annotation?.score ?? '-'}</strong>
                <span>Annotator</span><strong>{annotation?.annotator ?? '-'}</strong>
                <span>Created At</span><strong>{annotation?.createdAt ?? '-'}</strong>
              </div>
              <p>{annotation?.comment ?? '无标注备注'}</p>
            </section>
          </>
        ) : (
          <div className="empty-state">暂无待复审任务</div>
        )}
      </main>
      <aside className="action-panel">
        <div className="section-title">复审面板</div>
        <div className="decision-options">
          {(['approve', 'reject', 'needs_fix'] as const).map((value) => (
            <button key={value} className={`decision ${value} ${decision === value ? 'active' : ''}`} onClick={() => setDecision(value)}>{value}</button>
          ))}
        </div>
        <label className="field-label">Review Comment</label>
        <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="填写复审结论和修改建议" />
        <button className="primary-btn wide" onClick={() => void saveReview()} disabled={!activeTask || submitting}>
          <Save size={16} />{submitting ? '保存中' : '保存复审'}
        </button>
      </aside>
    </div>
  );
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '未知错误';
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <section className="text-block">
      <div className="section-title">{title}</div>
      <p>{text}</p>
    </section>
  );
}
