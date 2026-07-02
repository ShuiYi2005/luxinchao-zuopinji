# DECISIONS.md — 技术选型记录

## 后端框架: Express (Node.js) vs FastAPI

| 选项 | 结论 |
|------|------|
| FastAPI (Python) | ❌ 否决 |
| **Express (Node.js + TypeScript)** | ✅ **选定** |

**原因:**
- 前端已用 React + TypeScript，后端统一 TypeScript 减少语言切换成本
- 共享同一套类型定义（domain.ts）——前端后端类型完全同步
- 数据标注场景虽适合 Python 生态，但本项目不涉及复杂 ML/NLP 计算
- Express 生态成熟，Prisma ORM 对 SQLite 支持完善

## ORM: Prisma vs TypeORM vs Drizzle

| 选项 | 结论 |
|------|------|
| TypeORM | ❌ 否决 |
| Drizzle | ❌ 否决 |
| **Prisma 5+** | ✅ **选定** |

**原因:**
- Prisma Schema 可作为唯一事实源，自动生成 TypeScript 类型
- Migration 机制成熟可靠
- 与 Zod 配合良好——Prisma 出类型 → Zod 做运行时校验
- 社区活跃，SQLite 支持完善

## 校验: Zod vs Joi vs Yup

| 选项 | 结论 |
|------|------|
| Joi | ❌ 否决 |
| Yup | ❌ 否决 |
| **Zod 3+** | ✅ **选定** |

**原因:**
- TypeScript 原生，类型推断最佳
- 与 Prisma 生成的类型天然互补
- 轻量无运行时副作用

## 数据库: SQLite vs PostgreSQL

| 选项 | 结论 |
|------|------|
| PostgreSQL | ❌ 否决（开发阶段） |
| **SQLite** | ✅ **选定** |

**原因:**
- 本地一键启动，零配置
- Prisma 抽象了数据库差异，未来可平滑迁到 PostgreSQL
- 本项目单进程并发场景，SQLite 性能足够

## 测试: Vitest + Supertest

| 选项 | 结论 |
|------|------|
| Jest | ❌ 否决 |
| Mocha + Chai | ❌ 否决 |
| **Vitest + Supertest** | ✅ **选定** |

**原因:**
- 前端已使用 Vitest，统一测试框架
- Supertest 是 Express 集成测试的标准选择
- Vitest 与 Vite 共享配置，启动更快

## Docker: 单容器 vs 多容器

| 选项 | 结论 |
|------|------|
| 多容器（前后端分离） | ❌ 否决 |
| **单容器（Express serve 前端+API）** | ✅ **选定** |

**原因:**
- SQLite 文件数据库，无需独立数据库容器
- 单容器部署最简单，一键启动最直接
- 前端 build 产物由 Express 作为静态文件 serve
