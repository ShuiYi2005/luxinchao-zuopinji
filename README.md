# LabelOps Studio

LabelOps Studio 是一个 AI 数据标注与质检工作台，包含：

- Admin：创建数据集、导入 JSONL、查看任务列表、统计质量、导出 reviewed JSONL。
- Annotator：领取未标注任务，提交 `-1 / 0 / 1` 标注与备注。
- Reviewer：复审已标注任务，提交 `approve / reject / needs_fix`。

技术栈：React + Vite + TypeScript + Express + Prisma + SQLite。

## 一条命令启动

首次解压后：

```powershell
npm run setup
npm run dev
```

打开脚本输出的前端地址，默认是：

```text
http://localhost:5173
```

如果 5173 已被占用，`dev.ps1` 会自动选择下一个可用端口，并在终端打印实际地址。

## 一条命令验收

```powershell
npm run verify
```

它会执行：

- 后端测试
- 前端测试
- 前端构建
- 后端构建
- Prisma migration
- seed 初始化
- 真实 HTTP 核心链路：创建数据集 → 导入 JSONL → 标注 → 复审 → 导出

## 本地配置

`npm run setup` 会自动生成：

- `backend/.env`
- `frontend/.env`

这些文件被 `.gitignore` 排除，不需要提交。默认配置：

```text
DATABASE_URL=file:../data/labelops.db
PORT=3000
NODE_ENV=development
VITE_LABEL_OPS_API_URL=/api
VITE_USE_MOCK=false
```

## Docker 启动

```powershell
docker compose up --build
```

访问：

```text
http://localhost:3000
```

Docker Desktop 中应能看到容器：

```text
labelops-studio-app
```

后台创建并启动容器：

```powershell
docker compose up -d --build
```

## 角色

页面右上角可以切换角色。

| 角色 | 用户名 | 能力 |
|------|--------|------|
| admin | super_admin | 数据集、导入、任务、统计、导出 |
| annotator | linzhou | 标注任务 |
| reviewer | shenlan | 复审任务 |

Demo 权限通过请求头传递，无登录系统。

## 常见问题

### 页面看起来没数据

先运行：

```powershell
npm run setup
```

它会执行 migration 和 seed。seed 完成后应有 3 个数据集和 22 条示例任务。

### 前端打开后请求失败

确认后端在 3000 端口运行：

```powershell
curl http://localhost:3000/api/datasets
```

开发模式下前端通过 Vite proxy 把 `/api` 转发到 `http://localhost:3000`。

### 前端端口不是 5173

说明 5173 已被占用。看 `npm run dev` 输出的实际地址。

## 交付文件

- `scripts/setup.ps1`：安装依赖、生成 env、迁移数据库、seed 数据。
- `scripts/dev.ps1`：启动本地开发后端与前端。
- `scripts/verify.ps1`：测试、构建和核心链路验收。
- `handoff/IMPLEMENTATION-SUMMARY.md`：实现摘要。
- `handoff/VERIFICATION-REPORT.md`：验证报告。
- `handoff/PRODUCTIZATION-HANDOFF.md`：产品化交接。
