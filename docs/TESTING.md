# TESTING.md — 测试规范

## 测试框架

- **后端**: Vitest + Supertest
- **前端**: Vitest + Testing Library（已有）

## 后端测试结构

```
backend/tests/
├── setup.ts                  ← 测试环境初始化（测试用 SQLite 数据库）
├── test-import.ts            ← JSONL 导入校验 + 状态流转
├── test-annotation.ts        ← 标注提交 + 状态变更 + 事务一致性
├── test-review.ts            ← 复审提交 + 状态变更 + decision 映射
└── test-export.ts            ← reviewed 数据导出
```

## 后端测试策略

### JSONL 导入校验测试
| 用例 | 预期 |
|------|------|
| 合法 JSONL（每行含 input） | 201，imported = 行数 |
| 全部行无效 | 400，返回 errors |
| 部分行无效 | 200，返回 imported + errors |
| 缺少 input 字段 | errors 包含行号 |
| 非 JSON 行 | errors 包含行号 |
| 空内容 | 400，error = "导入内容为空" |

### 标注状态流转测试
| 用例 | 预期 |
|------|------|
| 标注 unlabeled 任务 | 201，返回 annotation + task.status === "labeled" |
| 标注已 labeled 任务 | 400，error 提示状态错误 |
| 标注已 reviewed 任务 | 400 |
| annotator 来源 | 从 X-Username 读取，与 body 中的值无关 |

### 复审状态流转测试
| 用例 | 预期 |
|------|------|
| decision = approve | 201，task.status === "reviewed" |
| decision = reject | 201，task.status === "rejected" |
| decision = needs_fix | 201，task.status === "unlabeled" |
| 复审未 labeled 任务 | 400 |
| reviewer 来源 | 从 X-Username 读取 |

### 导出测试
| 用例 | 预期 |
|------|------|
| 导出 reviewed 数据 | 响应 Content-Type: application/x-ndjson |
| 字段完整性 | 每行含 input, referenceAnswer, modelAnswer, score, annotationComment, reviewDecision, reviewComment |
| 使用 latest 记录 | 多次标注时取最新一条 |
| 无 reviewed 数据 | 返回空字符串 |

## 测试环境

- 使用独立的测试 SQLite 数据库文件（如 `:memory:` 或 `test.db`）
- 每个测试套件运行前重建 schema
- 每个测试用例独立，互不污染
