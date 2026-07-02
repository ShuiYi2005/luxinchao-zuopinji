# LabelOps Studio 产品化交接

## 当前定位

当前版本是“可运行、可演示、可验收”的 Demo/MVP，并已完成一轮面向面试交付观感的产品化细节补丁。

它已经完成通用开发阶段的核心目标：
- 前后端真实对接。
- Admin / Annotator / Reviewer 三角色工作流可用。
- Dataset / Task / Annotation / Review 数据模型落地。
- JSONL 导入、任务标注、任务复审、reviewed JSONL 导出闭环可跑通。
- 根目录一键 `setup/dev/verify` 命令可用。
- Docker 单容器部署可用，容器名为 `labelops-studio-app`。
- 自动化测试、构建和 HTTP smoke flow 可通过。
- 交接包已补齐：入口、需求对照、演示脚本、验证报告、实现摘要。

## 本轮产品化补丁已完成

本轮按 `handoff/PRODUCTIZATION-ACTION-SPEC.md` 采用最小补丁方案完成：

- 顶部日期真实化：不再固定显示 `2026-06-29 Mon`，改为运行时日期。
- 伪趋势指标处理：统计卡片移除“较昨日 +2.2%”；趋势图明确标注为示例趋势。
- 统计真实性审计：现有统计仍基于后端聚合和服务层计算，未引入静态假数据。
- Toast 反馈增强：Admin 导入/删除/下载、Annotator 标注、Reviewer 复审增加成功/失败提示。
- 防重复提交：提交中按钮保持 disabled，避免重复请求。
- 空状态补齐：数据集列表、任务中心、标注队列、复审队列增加引导性空态。
- 删除确认增强：展示数据集名称、关联任务数和级联删除警告。
- Demo 角色切换标注：顶部显示 `Demo 身份模拟`，并持久化最近选择的角色。
- 表单前端校验：数据集名称、JSONL 空输入继续前端拦截，并增加更明确的提示。
- 会话/API 错误友好化：`Session required`、`Forbidden`、后端不可达等错误转换为用户可读提示。

新增/更新的测试：
- `frontend/src/App.test.tsx`
- `frontend/src/components/AdminViews.test.tsx`

## 下一阶段原则

Productization System 下一阶段不应该推翻已有实现，也不应该重新写一套 specs。

建议方式：

1. 以 `handoff/REQUIREMENT-CHECKLIST.md` 为验收事实表。
2. 以 `handoff/VERIFICATION-REPORT.md` 为当前可运行状态记录。
3. 以现有测试为保护网，先补测试再增量增强。
4. 保持现有 API、状态机和数据模型稳定，除非有明确产品需求变更。
5. 每次增强后运行 `npm run verify`，必要时补充页面级手测记录。

## 本地与 Docker 入口

本地首次准备：

```powershell
npm run setup
```

本地开发启动：

```powershell
npm run dev
```

本地验收：

```powershell
npm run verify
```

Docker 后台启动：

```powershell
docker compose up -d --build
```

Docker 状态检查：

```powershell
docker ps --filter "name=labelops-studio-app"
```

访问地址：
- 本地开发前端：以 `npm run dev` 输出为准，默认 `http://127.0.0.1:5173`
- 本地后端：`http://localhost:3000`
- Docker：`http://localhost:3000`

## Demo 角色

| 角色 | Demo 身份 | 页面入口 | 当前能力 |
| --- | --- | --- | --- |
| Admin | `super_admin` | 顶部角色切换选择 `admin` | 数据集、导入、任务中心、统计、导出 |
| Annotator | `linzhou` | 顶部角色切换选择 `annotator` | 查看未标注任务并提交标注 |
| Reviewer | `shenlan` | 顶部角色切换选择 `reviewer` | 查看待复审任务并提交复审 |

说明：当前 Demo 无登录页，前端角色切换会让 API 客户端带上 `X-User-Role` 和 `X-Username` 请求头。页面已明确标注 `Demo 身份模拟`。生产化需要接真实登录和服务端 session/JWT。

## 产品化阶段必须补

这些属于上线或更严肃试点前的必须补项：

1. 真实认证鉴权：替换 demo 角色切换和请求头身份，接登录、session/JWT、角色权限。
2. 用户与任务分配：补充用户管理、任务领取/分配策略、并发冲突处理。
3. 审计日志：记录导入、标注、复审、导出、删除等关键操作。
4. 数据库升级方案：生产建议 PostgreSQL；明确 migration、备份、恢复、回滚。
5. 文件级导入能力：当前是 textarea JSONL，产品化应支持文件上传、进度、失败报告下载。
6. 安全边界：导出权限、接口限流、输入体大小和敏感信息保护。

## 产品化阶段增强项

这些不阻塞 Demo，但会提升观感和可维护性：

- 趋势图接入真实历史快照或事件日志，替换当前示例趋势。
- 统计面板支持按数据集、时间范围、人员筛选。
- 导入结果支持复制、下载错误行、重新导入失败行。
- reviewed JSONL 导出支持字段选择和导出历史。
- 增加 e2e 测试，覆盖浏览器真实三角色协作链路。
- 增加 CI，自动运行测试、构建、Docker build。
- 增加 API 文档自动生成或 Swagger UI。

## 不建议重复做的事

下一阶段不建议：

- 不要重写已有 Express API。
- 不要重写现有 React 页面结构。
- 不要替换已经可运行的状态机。
- 不要绕开 `npm run verify` 直接声明完成。
- 不要把 demo 的示例趋势误写成真实生产指标。

合理方式是基于现有文件增量演进，并同步更新：

- `handoff/REQUIREMENT-CHECKLIST.md`
- `handoff/VERIFICATION-REPORT.md`
- `docs/DONE.md`
- 相关测试文件

## 运行产物说明

本地生成、无需作为源码提交：
- `backend/.env`：由 `npm run setup` 生成。
- `frontend/.env`：由 `npm run setup` 生成。
- `backend/data/labelops.db`：本地 SQLite 数据库，可删除后重新 setup/seed。
- `.local/*.log`：dev/verify 临时日志。
- `frontend/dist/`、`backend/dist/`：构建产物。
- `node_modules/`：依赖目录。

Docker 运行产物：
- `labelops-data` volume：保存容器内 SQLite 数据。
- `labelops-studio-app` 容器：由 `docker compose up -d --build` 创建。

交接时应说明：新电脑只需要源码、Node、npm、Docker Desktop；本地运行产物可重新生成。
