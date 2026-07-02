# RULES.md — 强制规则（不可违反）

1. **先 Spec，后 Coding** — 任何代码改动前先读对应 spec 文档
2. **必须测试** — 关键业务逻辑必须配套测试，修 bug 必须补回归
3. **分层不可破坏** — router 只做路由转发，业务逻辑进 service 层
4. **状态流转集中在 task-workflow.service.ts** — annotation/review service 不直接修改 task.status
5. **annotator/reviewer 不从 body 读** — 只从 X-Username 请求头获取
6. **标注/复审操作必须使用 Prisma $transaction** — 创建记录 + 更新 task.status 原子化
7. **JSONL 导入必须返回精确行号错误** — 全部失败→400，部分成功→200+errors
8. **统一错误格式** — `{ error: string, details?: unknown }`
9. **禁止弱类型透传** — 所有外部输入用 Zod 校验
10. **禁止硬编码** — 配置、密钥、本机路径必须通过环境变量注入
11. **禁止吞异常** — 外部调用必须考虑错误处理，不得 `catch` 后静默
12. **所有数据库变更走 Prisma migration** — 禁止手动改表
13. **所有新增配置同步 .env.example** — 禁止只写代码不更新配置模板
