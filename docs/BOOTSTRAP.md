# BOOTSTRAP.md - 从零启动指南

## 前置要求

- Node.js >= 18，推荐 Node.js 20 LTS；当前本地 Node 24 已通过验证。
- npm >= 9。
- 不需要单独安装数据库，本项目默认使用 SQLite 文件数据库。

## 本地开发启动

在项目根目录执行：

```powershell
npm run setup
npm run dev
```

`npm run setup` 会完成依赖安装、生成本地 env、执行 migration、写入 seed 数据。

`npm run dev` 会启动：

- 后端 API：`http://localhost:3000`
- 前端 Vite：默认 `http://127.0.0.1:5173`

如果 5173 已被占用，脚本会自动选择下一个可用端口。实际端口可从终端输出或 `.local/frontend-dev.log` 查看。

## 本地验收

```powershell
npm run verify
```

该命令会运行后端测试、前端测试、前端构建、后端编译检查，并启动临时生产服务执行真实 HTTP 链路：

创建数据集 -> 导入 JSONL -> 查询任务 -> 标注 -> 复审 -> 导出 reviewed JSONL。

## Docker 启动

```powershell
docker compose up --build
```

访问：

```text
http://localhost:3000
```

Docker Desktop 中的容器名称：

```text
labelops-studio-app
```

后台启动：

```powershell
docker compose up -d --build
```

## 验证启动成功

1. 打开前端地址。
2. 顶部可以切换 Admin / Annotator / Reviewer。
3. Admin 能看到 3 个 seed 数据集和任务统计。
4. Annotator 能提交标注。
5. Reviewer 能提交复审。
6. Admin 能导出 reviewed JSONL。
