# LabelOps Studio 交接包入口

## 项目一句话说明

LabelOps Studio 是一个 AI 数据标注与质检工作台 Demo/MVP，支持 Admin 创建数据集与导入任务、Annotator 标注任务、Reviewer 复审任务，最终由 Admin 导出 reviewed JSONL。

## 当前交付状态

当前项目处于“可运行、可演示、可验收”的 Demo/MVP 状态，并完成一轮产品化细节补丁。

已具备：
- 前后端真实 API 对接。
- SQLite + Prisma 数据落地。
- 三角色页面协作。
- 本地一键 setup/dev/verify。
- Docker 单容器启动。
- 自动化测试、构建、HTTP smoke flow。
- 面试演示脚本和需求对照表。
- 顶部真实日期、Demo 身份标注、正式 modal、toast 反馈、空状态和移动端横向溢出处理。

## 交接包目录说明

| 文件 | 用途 |
| --- | --- |
| `handoff/HANDOFF-README.md` | 交接包入口，推荐先读 |
| `handoff/IMPLEMENTATION-SUMMARY.md` | 实现范围、核心文件、已完成事项 |
| `handoff/REQUIREMENT-CHECKLIST.md` | 对照原始面试题逐项核验 |
| `handoff/DEMO-SCRIPT.md` | 面试现场可照读的演示脚本 |
| `handoff/STARTUP-RUNBOOK.md` | 解压后启动、Docker 运行、验收和排错步骤 |
| `handoff/VERIFICATION-REPORT.md` | 最近一次验证结果和已知限制 |
| `handoff/PRODUCTIZATION-HANDOFF.md` | 后续产品化阶段交接说明 |
| `handoff/PRODUCTIZATION-ACTION-SPEC.md` | 产品化动作规范与优先级来源 |
| `.spec/SPEC-MANIFEST.md` | spec 包入口和阅读顺序 |
| `README.md` | 根目录启动与常见问题 |

## 推荐阅读顺序

陌生开发者：

1. `handoff/HANDOFF-README.md`
2. `README.md`
3. `handoff/IMPLEMENTATION-SUMMARY.md`
4. `handoff/REQUIREMENT-CHECKLIST.md`
5. `.spec/SPEC-MANIFEST.md`

面试官：

1. `handoff/HANDOFF-README.md`
2. `handoff/DEMO-SCRIPT.md`
3. `handoff/STARTUP-RUNBOOK.md`
4. `handoff/REQUIREMENT-CHECKLIST.md`
5. `handoff/VERIFICATION-REPORT.md`

后续产品化负责人：

1. `handoff/PRODUCTIZATION-HANDOFF.md`
2. `handoff/PRODUCTIZATION-ACTION-SPEC.md`
3. `handoff/REQUIREMENT-CHECKLIST.md`
4. `handoff/VERIFICATION-REPORT.md`
5. `docs/DONE.md`

## 本地启动方式

首次准备：

```powershell
npm run setup
```

启动本地开发：

```powershell
npm run dev
```

访问地址：
- 后端 API：`http://localhost:3000`
- 前端页面：以 `npm run dev` 输出为准，默认 `http://127.0.0.1:5173`

如果 5173 被占用，脚本会自动使用下一个空闲端口，并在终端输出实际地址。

## Docker 启动方式

后台构建并启动：

```powershell
docker compose up -d --build
```

访问：

```text
http://localhost:3000
```

检查容器：

```powershell
docker ps --filter "name=labelops-studio-app"
```

期望看到容器 `labelops-studio-app` 处于 `healthy`。

## 测试与验收命令

完整验收：

```powershell
npm run verify
```

该命令会执行：
- 后端测试。
- 前端测试。
- 前端 build。
- 后端 build。
- Prisma migration。
- seed 初始化。
- 临时生产服务。
- 真实 HTTP smoke flow：创建数据集 -> 导入 JSONL -> 查询任务 -> 标注 -> 复审 -> 导出 reviewed JSONL。

## 三个角色的演示账号/身份

| 角色 | Demo 身份 | 用法 |
| --- | --- | --- |
| Admin | `super_admin` | 顶部角色切换选择 `admin` |
| Annotator | `linzhou` | 顶部角色切换选择 `annotator` |
| Reviewer | `shenlan` | 顶部角色切换选择 `reviewer` |

说明：当前 Demo 无登录系统，前端通过角色切换设置请求头，后端通过 `X-User-Role` 和 `X-Username` 执行 demo 权限判断。页面顶部已标注 `Demo 身份模拟`。

## 面试演示建议流程

1. 运行 `docker compose up -d --build` 或 `npm run dev`。
2. 打开 `http://localhost:3000` 或 dev 前端地址。
3. Admin 创建一个数据集。
4. Admin 用 JSONL textarea 导入一条合法任务，可附带一条错误行展示错误反馈。
5. 切换 Annotator，完成一条任务标注。
6. 切换 Reviewer，完成复审并选择 `approve`。
7. 切回 Admin，查看统计和任务状态。
8. 在导出中心下载 reviewed JSONL。
9. 展示 `npm run verify` 输出或验证报告。
10. 展示交接包：需求对照、验证报告、产品化交接。

完整话术见 `handoff/DEMO-SCRIPT.md`。

## 已知限制和后续产品化建议

非阻塞 Demo 限制：
- 趋势图已标注为示例趋势，但尚未接入真实历史快照或事件日志。
- Demo 角色切换不是生产登录鉴权。
- 当前 JSONL 导入是 textarea 形式，产品化建议支持文件上传和错误报告下载。
- SQLite 适合 Demo/MVP，高并发生产建议迁移 PostgreSQL。
- 审计日志、用户管理、生产权限策略仍属于后续产品化事项。

产品化建议见 `handoff/PRODUCTIZATION-HANDOFF.md`。

## 临时运行产物说明

这些文件由本地运行生成，不应作为源码交付重点：

| 路径 | 来源 | 是否需要提交 |
| --- | --- | --- |
| `backend/.env` | `npm run setup` 自动生成 | 不需要 |
| `frontend/.env` | `npm run setup` 自动生成 | 不需要 |
| `backend/data/labelops.db` | SQLite 本地数据库 | 不需要 |
| `.local/*.log` | dev/verify 日志 | 不需要 |
| `frontend/dist/` | 前端构建产物 | 不需要 |
| `backend/dist/` | 后端构建产物 | 不需要 |
| `node_modules/` | npm 依赖 | 不需要 |

Docker 相关：
- `labelops-data` volume 保存容器内 SQLite 数据。
- `labelops-studio-app` 是 compose 创建的应用容器。

新电脑解压后按 `README.md` 或本文档执行 `npm run setup` 即可重新生成本地运行产物。
