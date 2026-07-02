import { CheckCircle2, Keyboard, Send, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Awaitable, LabelOpsService } from '../services/labelopsService';
import type { Dataset, LabelOpsSnapshot, Score, Task } from '../types/domain';

type AnnotatorProps = {
  page: string;
  snapshot: LabelOpsSnapshot;
  service: LabelOpsService;
  username: string;
  onSnapshotChange: (snapshot?: Awaitable<LabelOpsSnapshot>) => Promise<void>;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
};

export function AnnotatorViews({ page, snapshot, service, username, onSnapshotChange, onNotify }: AnnotatorProps) {
  const queue = service.getAnnotatorQueue();
  const [activeId, setActiveId] = useState(queue[0]?.id ?? '');
  const [score, setScore] = useState<Score | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const activeTask = queue.find((task) => task.id === activeId) ?? queue[0];
  const completedToday = snapshot.annotations.filter((annotation) =>
    annotation.annotator === username || annotation.annotator === '林舟'
  ).length;

  useEffect(() => {
    if (!activeTask && queue[0]) setActiveId(queue[0].id);
  }, [activeTask, queue]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === '1') setScore(-1);
      if (event.key === '2') setScore(0);
      if (event.key === '3') setScore(1);
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') void handleSubmit();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function goNext(nextQueue = service.getAnnotatorQueue()) {
    const remaining = nextQueue.filter((task) => task.id !== activeTask?.id);
    setActiveId(remaining[0]?.id ?? '');
    setScore(null);
    setComment('');
  }

  async function handleSubmit() {
    if (!activeTask || score === null || submitting) return;

    setSubmitting(true);
    try {
      const nextSnapshot = await service.submitAnnotation({
        taskId: activeTask.id,
        annotator: username,
        score,
        comment
      });
      await onSnapshotChange(nextSnapshot);
      onNotify?.('标注已提交，任务已进入待复审', 'success');
      goNext(nextSnapshot.tasks.filter((task) => task.status === 'unlabeled'));
    } catch (error) {
      onNotify?.(toErrorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (page === 'mine' || page === 'progress') {
    return (
      <div className="page-stack">
        <div className="hero-strip">
          <div>
            <h2>{page === 'mine' ? '我的任务' : '我的进度'}</h2>
            <p>当前队列剩余 {queue.length} 条，今日已完成 {completedToday} 条。</p>
          </div>
        </div>
        <div className="task-card-grid">
          {queue.slice(0, 9).map((task) => (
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
    <WorkbenchShell
      datasets={snapshot.datasets}
      queue={queue}
      activeTask={activeTask}
      activeId={activeId}
      setActiveId={setActiveId}
      score={score}
      setScore={setScore}
      comment={comment}
      setComment={setComment}
      onSubmit={handleSubmit}
      onNext={() => goNext()}
      submitting={submitting}
      completedToday={completedToday}
    />
  );
}

function WorkbenchShell({
  datasets,
  queue,
  activeTask,
  activeId,
  setActiveId,
  score,
  setScore,
  comment,
  setComment,
  onSubmit,
  onNext,
  submitting,
  completedToday
}: {
  datasets: Dataset[];
  queue: Task[];
  activeTask?: Task;
  activeId: string;
  setActiveId: (id: string) => void;
  score: Score | null;
  setScore: (score: Score) => void;
  comment: string;
  setComment: (comment: string) => void;
  onSubmit: () => Promise<void>;
  onNext: () => void;
  submitting: boolean;
  completedToday: number;
}) {
  const dataset = useMemo(() => datasets.find((item) => item.id === activeTask?.datasetId), [datasets, activeTask]);

  return (
    <div className="workbench">
      <aside className="workbench-queue">
        <div className="queue-header">
          <strong>任务队列</strong>
          <span>{completedToday} / {completedToday + queue.length}</span>
        </div>
        {queue.map((task) => (
          <button key={task.id} className={`queue-item ${task.id === activeId ? 'active' : ''}`} onClick={() => setActiveId(task.id)}>
            <strong>{task.id}</strong>
            <span>{task.input}</span>
          </button>
        ))}
        {queue.length === 0 && (
          <div className="empty-state compact">
            <strong>当前没有未标注任务</strong>
            <p>等待管理员导入新任务，或等待复审 needs_fix 回流。</p>
          </div>
        )}
      </aside>
      <main className="sample-pane">
        <div className="pane-header">
          <div>
            <span className="eyebrow">{dataset?.name ?? '默认数据集'}</span>
            <h2>样本内容区</h2>
          </div>
          <span className="badge status-unlabeled">unlabeled</span>
        </div>
        {activeTask ? (
          <>
            <TextBlock title="Input" text={activeTask.input} />
            <TextBlock title="Reference Answer" text={activeTask.referenceAnswer || '无参考答案'} />
            <TextBlock title="Model Answer" text={activeTask.modelAnswer || '无模型回答'} />
          </>
        ) : (
          <div className="empty-state">暂无待标注任务</div>
        )}
      </main>
      <aside className="action-panel">
        <div className="section-title">标注面板</div>
        <div className="score-options">
          {([-1, 0, 1] as const).map((value) => (
            <button key={value} className={`score-option score-${value} ${score === value ? 'active' : ''}`} onClick={() => setScore(value)}>
              <strong>{value}</strong>
              <span>{value === -1 ? '差' : value === 0 ? '一般' : '好'}</span>
            </button>
          ))}
        </div>
        <label className="field-label">Comment</label>
        <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="建议填写原因，便于复审追踪" />
        {!comment && <p className="hint">建议填写原因</p>}
        <button className="primary-btn wide" disabled={score === null || !activeTask || submitting} onClick={() => void onSubmit()}>
          <Send size={16} />{submitting ? '提交中' : '提交标注'}
        </button>
        <button className="ghost-btn wide" onClick={onNext}><SkipForward size={16} />下一条</button>
        <div className="shortcut-card"><Keyboard size={16} />1=-1，2=0，3=1，Ctrl/Cmd + Enter 提交</div>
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
      <div className="section-title"><CheckCircle2 size={15} />{title}</div>
      <p>{text}</p>
    </section>
  );
}
