import type { PlatformStats, Score, TaskStatus } from '../types/domain';

const statusLabels: Record<TaskStatus, string> = {
  unlabeled: '未标注',
  labeled: '待复审',
  reviewed: '已通过',
  rejected: '已驳回'
};

const scoreLabels: Record<Score, string> = {
  [-1]: '差',
  0: '一般',
  1: '好'
};

export function DonutChart({ stats }: { stats: PlatformStats }) {
  const total = Math.max(stats.totalTasks, 1);
  const segments = Object.entries(stats.statusCounts).map(([status, value]) => ({
    status: status as TaskStatus,
    value,
    percent: Math.round((value / total) * 100)
  }));

  return (
    <div className="chart-card">
      <div className="section-title">状态分布</div>
      <div className="donut-row">
        <div
          className="donut"
          style={{
            background: `conic-gradient(#9ca3af 0 ${segments[0].percent}%, #2563eb ${segments[0].percent}% ${
              segments[0].percent + segments[1].percent
            }%, #16a34a ${segments[0].percent + segments[1].percent}% ${
              segments[0].percent + segments[1].percent + segments[2].percent
            }%, #dc2626 0)`
          }}
        >
          <span>{stats.passRate}%</span>
        </div>
        <div className="legend-list">
          {segments.map((segment) => (
            <div key={segment.status} className="legend-row">
              <span className={`dot status-${segment.status}`} />
              <span>{statusLabels[segment.status]}</span>
              <strong>{segment.value}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ScoreBars({ stats }: { stats: PlatformStats }) {
  const max = Math.max(...Object.values(stats.scoreCounts), 1);

  return (
    <div className="chart-card">
      <div className="section-title">分数分布</div>
      {([-1, 0, 1] as const).map((score) => (
        <div className="bar-row" key={score}>
          <span>{scoreLabels[score]}</span>
          <div className="bar-track">
            <div className={`bar-fill score-${score}`} style={{ width: `${(stats.scoreCounts[score] / max) * 100}%` }} />
          </div>
          <strong>{stats.scoreCounts[score]}</strong>
        </div>
      ))}
    </div>
  );
}

export function TrendChart() {
  return (
    <div className="chart-card span-2">
      <div className="section-title">示例趋势（待接入历史快照）</div>
      <svg className="trend-chart" viewBox="0 0 720 220" role="img" aria-label="示例趋势图">
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[40, 80, 120, 160].map((y) => (
          <line key={y} x1="36" y1={y} x2="690" y2={y} stroke="#e5eef8" />
        ))}
        <path d="M40 166 L140 136 L240 146 L340 102 L440 118 L560 84 L680 62 L680 190 L40 190 Z" fill="url(#trendFill)" />
        <path d="M40 166 L140 136 L240 146 L340 102 L440 118 L560 84 L680 62" fill="none" stroke="#1688e8" strokeWidth="4" />
        <path d="M40 178 L140 160 L240 154 L340 144 L440 132 L560 126 L680 112" fill="none" stroke="#14b8a6" strokeDasharray="8 8" strokeWidth="3" />
      </svg>
      <p className="chart-note">示例趋势用于演示布局；真实趋势需接入历史快照或事件日志。</p>
    </div>
  );
}
