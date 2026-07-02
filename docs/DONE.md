# DONE.md - Definition of Done

## 代码交付标准

- [x] Admin / Annotator / Reviewer 三个角色页面存在并可切换。
- [x] 数据集管理、JSONL 导入、任务列表、标注、复审、统计、reviewed JSONL 导出均有前后端实现。
- [x] 前端默认连接真实后端 API，mock 仅用于测试或显式配置。
- [x] `backend/.env` 和 `frontend/.env` 可由 `npm run setup` 自动生成。
- [x] SQLite migration 与 seed 可在本地初始化；Node 24 与 Prisma CLI 首次迁移失败时有本地 fallback。
- [x] Docker 镜像构建与 compose 启动路径已实现。
- [x] 产品化细节补丁已落地：真实顶部日期、Demo 身份标注、正式 modal、toast 反馈、空状态、级联删除提示、示例趋势说明。

## 本地交付命令

- [x] `npm run setup`：已验证通过。
- [x] `npm run dev`：可启动后端 3000 与前端开发服务；5173 被占用时自动避让。
- [x] `npm run verify`：作为最终验收命令。

## 测试标准

- [x] 后端测试通过：5 个测试文件，18 个测试。
- [x] 前端测试通过：5 个测试文件，18 个测试。
- [x] JSONL 导入校验测试通过。
- [x] 标注状态流转测试通过。
- [x] 复审状态流转测试通过。
- [x] reviewed JSONL 导出测试通过。
- [x] 产品化细节测试通过：顶部日期、Demo 身份标注、统计卡片、删除弹窗、任务空态。
- [x] 真实 HTTP 核心链路通过：创建数据集 -> 导入 JSONL -> 查询任务 -> 标注 -> 复审 -> 导出。

## 文档标准

- [x] `README.md` 存在，说明 setup/dev/verify/Docker/角色/排错。
- [x] `docs/BOOTSTRAP.md` 说明从零启动流程。
- [x] `docs/CONFIG.md` 说明 env 与端口配置。
- [x] `docs/DATA-LIFECYCLE.md` 说明数据库初始化、seed、重置、导出语义。
- [x] `docs/TESTING.md` 描述测试策略。

## 产品化交接标准

- [x] `handoff/IMPLEMENTATION-SUMMARY.md` 已生成。
- [x] `handoff/HANDOFF-README.md` 已生成。
- [x] `handoff/REQUIREMENT-CHECKLIST.md` 已生成并覆盖题目要求。
- [x] `handoff/DEMO-SCRIPT.md` 已生成。
- [x] `handoff/VERIFICATION-REPORT.md` 已生成并按真实命令结果更新。
- [x] `handoff/PRODUCTIZATION-HANDOFF.md` 已生成。
- [x] `handoff/PRODUCTIZATION-ACTION-SPEC.md` 已作为产品化动作事实源。
- [x] 已列出已知注意事项：PowerShell 输出捕获、Prisma Windows 文件锁、端口占用自动避让、Demo 角色切换非生产鉴权、趋势图仍为示例趋势。

## 当前真实验证结果

验证时间：2026-07-01。

- [x] 前端定向产品化测试通过：2 个测试文件，7 个测试。
- [x] 前端完整测试通过：5 个测试文件，18 个测试。
- [x] `npm run verify` exit 0：后端测试、前端测试、前端 build、后端 build、HTTP smoke flow 通过。
- [x] Docker 容器 `labelops-studio-app` 状态：`running healthy`，`http://localhost:3000` 返回 200，API/统计/导出 smoke 检查通过。
