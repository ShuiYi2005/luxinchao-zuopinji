# DATA-LIFECYCLE.md - 数据生命周期

## 数据库位置

本地 SQLite 数据库位于：

```text
backend/data/labelops.db
```

Docker 数据库位于容器内：

```text
/app/backend/data/labelops.db
```

并通过 `labelops-data` volume 持久化。

## 初始化流程

本地：

```powershell
npm run setup
```

Docker：

```powershell
docker compose up --build
```

初始化顺序：

1. 生成 Prisma Client。
2. 执行 migration。
3. 写入 seed 数据。

在当前 Windows + Node 24 环境中，Prisma CLI 的 schema engine 首次迁移可能失败；`setup.ps1` 会自动使用 `scripts/migrate-local.ts` 读取现有 migration SQL，通过 Prisma Client 完成同等建表并写入 `_prisma_migrations` 记录。后续 `prisma migrate deploy` 可识别为已应用。

## Seed 数据

`scripts/seed.ts` 可重复执行，使用 upsert 写入：

- 3 个数据集。
- 22 个任务。
- 标注与复审示例记录。

## 重置本地数据

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/setup.ps1 -ResetDatabase
```

## 级联删除

Prisma schema 中配置了 `onDelete: Cascade`：

- 删除 Dataset 会删除其 Task。
- 删除 Task 会删除其 Annotation 和 Review。

## 导出语义

reviewed JSONL 导出只导出 `reviewed` 状态任务，并使用最新 annotation / review 记录。
