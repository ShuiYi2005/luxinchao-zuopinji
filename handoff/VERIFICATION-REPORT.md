# LabelOps Studio 验证报告

验证日期：2026-07-01  
验证环境：Windows / PowerShell / Node.js 24.x / Docker Desktop  
验证范围：自动化测试、构建、HTTP 核心链路、Docker 容器状态、产品化细节补丁验证记录。

## 结论

当前版本达到“可运行、可演示、可验收”的 Demo/MVP 状态，并完成了一轮产品化细节补丁。

已验证通过：
- 前端定向产品化测试：2 个测试文件，7 个测试通过。
- 前端完整 Vitest：5 个测试文件，18 个测试通过。
- `npm run verify`：通过，exit 0。
- 后端 Vitest：5 个测试文件，18 个测试通过。
- 前端生产 build：通过。
- 后端 build：通过。
- HTTP smoke flow：通过。
- Docker 容器状态：通过，`labelops-studio-app` 运行中且 healthcheck 为 `healthy`。

## 本轮产品化补丁验证

已执行命令：

```powershell
cd frontend
npm test -- --run src/App.test.tsx src/components/AdminViews.test.tsx
npm test -- --run
```

结果：

| 项目 | 结果 |
| --- | --- |
| App + Admin 产品化定向测试 | 2 个测试文件，7 个测试通过 |
| 前端完整 Vitest | 5 个测试文件，18 个测试通过 |

覆盖的产品化点：
- 顶部日期改为运行时真实日期，格式 `YYYY-MM-DD Day`。
- 顶部角色切换显示 `Demo 身份模拟`，并持久化最近选择的 demo 角色。
- 统计卡片移除无真实来源的“较昨日 +2.2%”，改为 `实时统计`。
- 趋势图明确标注为示例趋势，避免误导为真实历史指标。
- 数据集删除确认弹窗展示数据集名称、关联任务数和级联删除警告。
- 任务中心无匹配任务时展示引导性空状态。
- Admin 导入、删除、下载，以及 Annotator/Reviewer 提交增加 toast 成功/失败反馈。
- 导入 JSONL 弹窗显示待导入非空行数。

## 自动化验证

最终交付前执行命令：

```powershell
npm run verify
```

`verify.ps1` 覆盖内容：

1. 后端测试。
2. 前端测试。
3. 前端生产构建。
4. 后端 Prisma Client 生成与 TypeScript 构建。
5. Prisma migration。
6. seed 数据初始化。
7. 临时生产服务启动。
8. 真实 HTTP smoke flow。

自动化测试结果：

| 项目 | 结果 |
| --- | --- |
| 后端 Vitest | 5 个测试文件，18 个测试通过 |
| 前端 Vitest | 5 个测试文件，18 个测试通过 |
| 前端 build | 通过 |
| 后端 build | 通过 |
| HTTP smoke flow | 通过 |

HTTP smoke flow 覆盖：
- frontend shell returns HTTP 200
- dataset creation works
- JSONL import creates one task
- task list returns imported task
- annotation moves task to labeled
- review approve moves task to reviewed
- reviewed JSONL export contains verify sample

说明：如果 3000 端口已被现有服务占用，`verify.ps1` 会自动选择下一个空闲端口启动隔离生产服务，并在验证结束后关闭。

## Docker 验证

执行或检查命令：

```powershell
docker compose up -d --build
docker ps --filter "name=labelops-studio-app"
```

本轮检查结果：
- `docker compose config --quiet`：通过。
- `docker compose up -d --build`：通过，镜像 `labelops-studio:1.0` 构建成功，容器已启动。
- `docker ps --filter "name=labelops-studio-app"`：显示 `Up ... (healthy)`。
- `GET http://localhost:3000/`：返回 200，加载生产资产 `/assets/index-CmbTjkCD.js` 与 `/assets/index-C5OTNYms.css`。
- `GET http://localhost:3000/api/datasets`：返回 3 个 seed 数据集。
- `GET http://localhost:3000/api/stats/dashboard?datasetId=ds-code`：返回统计数据。
- `GET http://localhost:3000/api/exports/reviewed-jsonl?datasetId=ds-code`：返回 reviewed JSONL。

Docker 当前状态：
- 容器名：`labelops-studio-app`
- 访问地址：`http://localhost:3000`
- 健康状态：`healthy`
- `GET http://localhost:3000/` 返回 200
- `GET http://localhost:3000/api/datasets` 返回 200

Docker 数据说明：
- Docker 使用 volume `labelops-data` 持久化 `/app/backend/data/labelops.db`。
- 容器启动脚本会执行 migration，并在空库时执行 seed。

## 页面级手测记录

最近一轮页面级手测通过项：

| 场景 | 结果 | 说明 |
| --- | --- | --- |
| Admin 新建数据集 | 通过 | 使用正式 modal 提交，列表出现新数据集 |
| Admin JSONL 导入 | 通过 | textarea 导入，成功行写入任务 |
| JSONL 错误行展示 | 通过 | 导入结果展示 `imported` 和错误行 |
| 删除确认弹窗 | 通过 | 正式 modal，包含级联删除影响说明 |
| 任务中心高级筛选 | 通过 | 数据集、负责人、最新分数、复审决策筛选面板可展开并生效 |
| Annotator 标注 | 通过 | 可查看任务内容并提交 `-1/0/1` 与 comment |
| Annotator 快捷键 | 通过 | 标注工作台支持键盘快捷操作 |
| Reviewer 复审 | 通过 | 可提交 `approve/reject/needs_fix` 与 comment |
| reviewed JSONL 导出 | 通过 | Admin 可预览和下载 reviewed 数据 |
| 移动端 390px | 通过 | 页面级无横向溢出，表格在内部滚动 |

本轮产品化补丁新增了自动化测试覆盖，并已补充页面级复查截图证据，保存于 `.local/productization-audit-20260701/`。

## 已知非阻塞建议

以下问题不阻塞面试 Demo，但建议产品化阶段继续处理：

- 趋势图目前已标注为示例趋势；后续应接入真实历史快照或事件日志。
- Demo 角色切换不是生产登录鉴权；当前后端权限通过 `X-User-Role` / `X-Username` 请求头识别。
- 文件导入仍是 textarea JSONL；产品化建议增加文件上传、进度条和错误报告下载。
- 生产化前应补充更完整的登录、审计日志、用户管理和权限策略。
- SQLite 适合 Demo/MVP；多人高并发生产环境建议迁移 PostgreSQL。

## 临时运行产物

以下文件或目录由本地运行生成，不作为源码交付重点：
- `backend/.env`
- `frontend/.env`
- `backend/data/labelops.db`
- `.local/*.log`
- `frontend/dist/`
- `backend/dist/`
- `node_modules/`

这些内容已由 `.gitignore` 或构建流程覆盖，交接时只需要说明如何通过 `npm run setup`、`npm run dev`、`npm run verify` 重新生成。
