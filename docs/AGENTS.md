# AGENTS.md — 开发原则

> 适用于 Claude Code（产品经理）和 Codex（实施者）

## 项目定位
LabelOps Studio 是一个独立 Web 应用（非平台集成项目），因此：
- **无 platform/** 目录 — 不存在需保护的第三方源码
- **无 adapters/** 目录 — 不存在平台适配层
- **有 frontend/** + **backend/** 两层 — 标准前后端分离 Web 应用

## 角色分工
| 角色 | 阶段 | 产出 |
|------|------|------|
| Claude Code | 产品经理 | specs/, docs/, Docker, 约束清单 |
| Codex | 实施者 | backend/src/*, tests/, frontend 集成改动 |

## 核心原则
1. **先 Spec 后 Coding** — 代码实现前必须阅读 specs/designs/ 和 specs/tools/
2. **specs/ 和 docs/ 是事实源** — .spec/ 为打包产物，不反向同步
3. **必须测试** — 关键业务逻辑必须有测试覆盖
4. **遵守 CODE-STANDARD.md** — 代码质量不可妥协
5. **分层清晰** — services/ 写业务逻辑，routers/ 只做路由转发

## 约束清单（Codex 必读）
- 代码放 backend/src/
- 测试放 backend/tests/
- 修改代码前先读 specs/ 对应文档
- 遵守 CODE-STANDARD.md、CONFIG.md、DATA-LIFECYCLE.md
- 所有数据库变更走 Prisma migration
- 所有新增配置同步 .env.example
- 禁止硬编码配置、密钥、本机路径
- 外部输入必须校验（Zod）
- 关键业务必须有测试覆盖
- 状态流转集中在 task-workflow.service.ts
