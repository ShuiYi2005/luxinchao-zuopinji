import {
  BarChart3,
  Bell,
  CheckSquare,
  ClipboardList,
  Database,
  Download,
  FileCheck2,
  LayoutDashboard,
  Search,
  ShieldCheck,
  UserCircle2
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminViews } from './components/AdminViews';
import { AnnotatorViews } from './components/AnnotatorViews';
import { ReviewerViews } from './components/ReviewerViews';
import { labelOpsService, type Awaitable, type LabelOpsService } from './services/labelopsService';
import type { LabelOpsSnapshot, Role } from './types/domain';

type MenuItem = {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
};

type ToastTone = 'success' | 'error' | 'info';

const roleProfiles: Record<Role, { roleLabel: string; displayName: string; username: string }> = {
  admin: {
    roleLabel: 'Admin 管理员',
    displayName: 'Admin 管理员',
    username: 'super_admin'
  },
  annotator: {
    roleLabel: 'Annotator 标注员',
    displayName: '林舟',
    username: 'linzhou'
  },
  reviewer: {
    roleLabel: 'Reviewer 复审员',
    displayName: '沈岚',
    username: 'shenlan'
  }
};

const roleLabels: Record<Role, string> = {
  admin: roleProfiles.admin.roleLabel,
  annotator: roleProfiles.annotator.roleLabel,
  reviewer: roleProfiles.reviewer.roleLabel
};

const menus: Record<Role, MenuItem[]> = {
  admin: [
    { id: 'dashboard', label: '仪表盘', icon: LayoutDashboard },
    { id: 'datasets', label: '数据集管理', icon: Database },
    { id: 'tasks', label: '任务中心', icon: ClipboardList },
    { id: 'quality', label: '质检统计', icon: BarChart3 },
    { id: 'export', label: '导出中心', icon: Download }
  ],
  annotator: [
    { id: 'mine', label: '我的任务', icon: ClipboardList },
    { id: 'workbench', label: '标注工作台', icon: CheckSquare },
    { id: 'progress', label: '我的进度', icon: BarChart3 }
  ],
  reviewer: [
    { id: 'pending', label: '待复审任务', icon: FileCheck2 },
    { id: 'review', label: '复审工作台', icon: ShieldCheck },
    { id: 'quality', label: '质检统计', icon: BarChart3 }
  ]
};

const defaultPage: Record<Role, string> = {
  admin: 'dashboard',
  annotator: 'workbench',
  reviewer: 'review'
};

const ROLE_STORAGE_KEY = 'labelops-role';
const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function formatTopbarDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day} ${dayLabels[date.getDay()]}`;
}

function isRole(value: string | null): value is Role {
  return value === 'admin' || value === 'annotator' || value === 'reviewer';
}

function getInitialRole(): Role {
  if (typeof window === 'undefined') return 'admin';
  const storedRole = window.localStorage.getItem(ROLE_STORAGE_KEY);
  return isRole(storedRole) ? storedRole : 'admin';
}

export default function App({ service = labelOpsService }: { service?: LabelOpsService }) {
  const [role, setRole] = useState<Role>(() => getInitialRole());
  const [page, setPage] = useState(() => defaultPage[getInitialRole()]);
  const [snapshot, setSnapshot] = useState<LabelOpsSnapshot>(() => service.getSnapshot());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [todayLabel, setTodayLabel] = useState(() => formatTopbarDate());
  const [toast, setToast] = useState<{ id: number; tone: ToastTone; message: string } | null>(null);

  const currentMenu = menus[role];
  const currentPage = currentMenu.find((item) => item.id === page) ?? currentMenu[0];
  const currentUser = roleProfiles[role];
  const breadcrumb = useMemo(() => `LabelOps Studio / ${roleLabels[role]} / ${currentPage.label}`, [role, currentPage]);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now();
    setToast({ id, tone, message });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3200);
  }, []);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const loadedSnapshot = await service.reloadSnapshot();
      setSnapshot(loadedSnapshot);
    } catch (loadError) {
      setError(toErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    const timer = window.setInterval(() => setTodayLabel(formatTopbarDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    service.setIdentity?.({ role, username: currentUser.username });
  }, [service, role, currentUser.username]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  function changeRole(nextRole: Role) {
    service.setIdentity?.({ role: nextRole, username: roleProfiles[nextRole].username });
    window.localStorage.setItem(ROLE_STORAGE_KEY, nextRole);
    setRole(nextRole);
    setPage(defaultPage[nextRole]);
  }

  const refreshSnapshot = useCallback(async (nextSnapshot?: Awaitable<LabelOpsSnapshot>): Promise<void> => {
    setRefreshing(true);
    setError(null);
    try {
      const resolvedSnapshot = await (nextSnapshot ?? service.reloadSnapshot());
      setSnapshot(resolvedSnapshot);
    } catch (refreshError) {
      const message = toErrorMessage(refreshError);
      setError(message);
      throw refreshError;
    } finally {
      setRefreshing(false);
    }
  }, [service]);

  function renderContent() {
    if (loading) {
      return <div className="empty-state" role="status">正在加载 LabelOps 数据</div>;
    }

    if (error && snapshot.datasets.length === 0 && snapshot.tasks.length === 0) {
      return (
        <div className="empty-state" role="alert">
          <strong>数据加载失败</strong>
          <p>{error}</p>
          <button className="primary-btn" onClick={() => void loadSnapshot()}>重试</button>
        </div>
      );
    }

    return (
      <>
        {error && (
          <div className="empty-state" role="alert">
            <strong>数据同步失败</strong>
            <p>{error}</p>
            <button className="ghost-btn" onClick={() => void refreshSnapshot()}>重新同步</button>
          </div>
        )}
        {role === 'admin' && (
          <AdminViews
            page={page}
            snapshot={snapshot}
            service={service}
            onSnapshotChange={refreshSnapshot}
            onNotify={showToast}
          />
        )}
        {role === 'annotator' && (
          <AnnotatorViews
            page={page}
            snapshot={snapshot}
            service={service}
            username={currentUser.username}
            onSnapshotChange={refreshSnapshot}
            onNotify={showToast}
          />
        )}
        {role === 'reviewer' && (
          <ReviewerViews
            page={page}
            snapshot={snapshot}
            service={service}
            username={currentUser.username}
            onSnapshotChange={refreshSnapshot}
            onNotify={showToast}
          />
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">LO</div>
          <div>
            <strong>LabelOps Studio</strong>
            <span>v1.0 Enterprise</span>
          </div>
        </div>
        <nav className="nav-list">
          {currentMenu.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => setPage(item.id)}>
                <Icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-user">
          <div className="avatar">AI</div>
          <div>
            <strong>{currentUser.displayName}</strong>
            <span>{roleLabels[role]}</span>
          </div>
        </div>
      </aside>
      <section className="main-shell">
        <header className="topbar">
          <div>
            <h1>{currentPage.label}</h1>
            <span>{breadcrumb}</span>
          </div>
          <div className="top-actions">
            {refreshing && <span className="date-pill">同步中</span>}
            <span className="date-pill">{todayLabel}</span>
            <button aria-label="搜索"><Search size={17} /></button>
            <button aria-label="通知"><Bell size={17} /></button>
            <span className="demo-mode-pill">Demo 身份模拟</span>
            <label className="role-switch">
              <span className="sr-only">角色切换</span>
              <select aria-label="角色切换" value={role} onChange={(event) => changeRole(event.target.value as Role)}>
                <option value="admin">admin</option>
                <option value="annotator">annotator</option>
                <option value="reviewer">reviewer</option>
              </select>
            </label>
            <div className="user-chip"><UserCircle2 size={18} />{currentUser.username}</div>
          </div>
        </header>
        <main className="content">{renderContent()}</main>
      </section>
      {toast && (
        <div className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
          {toast.message}
        </div>
      )}
    </div>
  );
}

function toErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return '未知错误';
  if (error.message === 'Session required') return '请先选择角色后再操作';
  if (error.message === 'Forbidden') return '当前角色无权执行该操作';
  if (error.message.includes('Failed to fetch')) return '无法连接后端服务，请确认 API 已启动';
  return error.message;
}
