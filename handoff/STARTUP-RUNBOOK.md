# LabelOps Studio 启动运行交接文件

本文给接手开发者、面试官或部署人员使用，目标是：拿到项目压缩包后，可以按步骤启动、访问、验证 LabelOps Studio。

## 1. 环境要求

本地运行需要：

- Windows + PowerShell
- Node.js 20+，当前项目已在 Node.js 24.x 下验证
- npm
- Docker Desktop，如使用 Docker 启动

如果只是用 Docker 演示，仍建议电脑可以联网，因为首次构建会拉取 `node:20-alpine` 镜像并执行 `npm ci`。

## 2. 解压后的项目位置

示例路径：

```powershell
cd "E:\LabelOps Studio1.0"
```

如果放到其他目录，只要在项目根目录执行命令即可。项目根目录应能看到：

- `package.json`
- `Dockerfile`
- `docker-compose.yml`
- `frontend/`
- `backend/`
- `scripts/`
- `handoff/`

## 3. 本地开发模式启动

首次准备：

```powershell
npm run setup
```

该命令会：

- 安装前后端依赖
- 生成 `backend/.env`
- 生成 `frontend/.env`
- 初始化 SQLite 数据库
- 执行 Prisma migration
- 写入 seed 示例数据

启动项目：

```powershell
npm run dev
```

访问地址：

- 后端 API：`http://localhost:3000`
- 前端页面：以终端输出为准，默认 `http://127.0.0.1:5173`

如果 5173 被占用，脚本会自动使用下一个空闲端口，并在终端输出实际地址。

## 4. Docker 模式启动

在项目根目录执行：

```powershell
docker compose up -d --build
```

检查容器：

```powershell
docker ps --filter "name=labelops-studio-app"
```

期望看到：

- 容器名：`labelops-studio-app`
- 状态：`healthy`
- 端口：`0.0.0.0:3000->3000/tcp`

访问页面：

```text
http://localhost:3000
```

Docker 容器会自动执行：

- Prisma migration
- seed 初始化
- 启动 Express 服务
- 托管前端静态页面

Docker 数据保存在 volume：

```text
labelops-data
```

## 5. 完整验收命令

在项目根目录执行：

```powershell
npm run verify
```

该命令会自动检查：

- 后端 Vitest
- 前端 Vitest
- 前端生产构建
- 后端 TypeScript 构建
- Prisma migration
- seed 初始化
- 临时生产服务
- HTTP smoke flow

HTTP smoke flow 覆盖：

1. 前端页面返回 200
2. 创建数据集
3. 导入 JSONL
4. 查询任务
5. 提交标注
6. 提交复审
7. 导出 reviewed JSONL

最近一次本机验证结果：

- `npm run verify`：通过
- 后端测试：5 个测试文件，18 个测试通过
- 前端测试：5 个测试文件，18 个测试通过
- 前端 build：通过
- 后端 build：通过
- HTTP smoke flow：通过

## 6. Demo 角色

页面右上角可以切换 Demo 身份：

| 角色 | Demo 用户 | 能力 |
| --- | --- | --- |
| Admin | `super_admin` | 数据集管理、JSONL 导入、任务中心、统计、reviewed JSONL 导出 |
| Annotator | `linzhou` | 查看未标注任务，提交 `-1 / 0 / 1` 标注和 comment |
| Reviewer | `shenlan` | 查看待复审任务，提交 `approve / reject / needs_fix` |

说明：当前是 Demo 身份模拟，不是生产登录系统。后端通过 `X-User-Role` 和 `X-Username` 请求头执行 demo 权限判断。

## 7. 面试演示推荐流程

1. 启动 Docker：`docker compose up -d --build`
2. 打开 `http://localhost:3000`
3. Admin 创建数据集
4. Admin 导入 JSONL，可包含一条合法行和一条错误行
5. 切换 Annotator，完成一条任务标注
6. 切换 Reviewer，选择 `approve` 完成复审
7. 切回 Admin，查看统计和任务状态
8. 打开导出中心，下载 reviewed JSONL
9. 展示 `npm run verify` 或 `handoff/VERIFICATION-REPORT.md`

更完整话术见：

```text
handoff/DEMO-SCRIPT.md
```

## 8. 常见问题

### 页面打不开

先确认服务是否启动：

```powershell
docker ps --filter "name=labelops-studio-app"
```

如果不是 Docker 模式，确认 `npm run dev` 终端输出的前端地址。

### Docker 命令连不上

如果看到类似：

```text
failed to connect to the docker API
```

通常是 Docker Desktop 没启动，或 Docker daemon 未就绪。启动 Docker Desktop 后再运行：

```powershell
docker compose up -d --build
```

### 页面没有数据

本地模式先执行：

```powershell
npm run setup
```

Docker 模式下容器启动会自动 seed。如果之前的 Docker volume 中已有旧数据，可以按需删除 volume 后重建。

### 端口 3000 被占用

Docker 模式默认映射 `3000:3000`。如果 3000 被占用，可以临时修改 `docker-compose.yml`：

```yaml
ports:
  - "3001:3000"
```

然后访问：

```text
http://localhost:3001
```

## 9. 打包交付说明

压缩项目时建议包含：

- `backend/`
- `frontend/`
- `scripts/`
- `handoff/`
- `docs/`
- `package.json`
- `package-lock.json`
- `Dockerfile`
- `docker-compose.yml`
- `README.md`

无需打包：

- `node_modules/`
- `frontend/dist/`
- `backend/dist/`
- `backend/data/labelops.db`
- `backend/.env`
- `frontend/.env`
- `.local/*.log`

这些运行产物可以通过 `npm run setup`、`npm run dev`、`npm run verify` 或 Docker 启动重新生成。

## 10. 离线交付提醒

如果另一台电脑不能联网，不建议只发源码压缩包，因为 Docker build 需要拉镜像和安装 npm 依赖。

离线交付应在有网电脑先构建镜像：

```powershell
docker compose build
docker save labelops-studio:1.0 -o labelops-studio-1.0.tar
```

另一台电脑导入镜像：

```powershell
docker load -i labelops-studio-1.0.tar
docker compose up -d
```

然后访问：

```text
http://localhost:3000
```
