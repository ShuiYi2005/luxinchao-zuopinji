# CONFIG.md - 配置说明

## 本地 env

`npm run setup` 会自动生成：

- `backend/.env`
- `frontend/.env`

这些文件属于本地运行产物，不需要提交。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | `file:../data/labelops.db` | Prisma SQLite URL；相对 `backend/prisma/schema.prisma` 解析，实际文件在 `backend/data/labelops.db`。 |
| `PORT` | `3000` | 后端 HTTP 端口。 |
| `NODE_ENV` | `development` | 本地开发环境。 |
| `VITE_LABEL_OPS_API_URL` | `/api` | 前端 API 基础路径；开发时由 Vite proxy 转发到后端。 |
| `VITE_USE_MOCK` | `false` | 默认连接真实后端 API；测试可显式启用 mock。 |

## 环境差异

| 环境 | DATABASE_URL | 访问地址 |
| --- | --- | --- |
| 本地开发 | `file:../data/labelops.db` | 前端端口由 `npm run dev` 输出，后端为 `http://localhost:3000`。 |
| 本地 verify | `file:../data/labelops.db` | 自动启动临时生产服务；3000 被占用时使用下一个空闲端口。 |
| Docker | `file:/app/backend/data/labelops.db` | `http://localhost:3000`。 |

## 注意事项

- Prisma 的 SQLite 相对路径按 schema 文件目录解析，因此本地不能写成 `file:./data/labelops.db`。
- Windows 上如果开发后端正在运行，`prisma generate` 可能遇到 engine DLL 文件锁；`npm run verify` 已对该场景做了后端 TypeScript 编译降级验证。
- 若需要重置本地演示数据，可执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/setup.ps1 -ResetDatabase
```
