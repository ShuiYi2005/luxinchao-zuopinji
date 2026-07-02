# LabelOps Studio 面试演示脚本

本脚本按现场演示顺序编写，可以照着操作和讲解。

## 0. 开场说明

可以先说：

> 这是一个 AI 数据标注与质检工作台 Demo/MVP。它覆盖 Admin、Annotator、Reviewer 三个角色，从数据集创建、JSONL 导入、标注、复审到 reviewed JSONL 导出形成闭环。项目提供本地一键命令、Docker 启动、测试和正式交接包。

## 1. 启动项目

如果用本地开发模式：

```powershell
npm run setup
npm run dev
```

说明：
- `setup` 会安装依赖、生成 env、执行 migration 和 seed。
- `dev` 会启动后端和前端。
- 前端端口以终端输出为准，默认 `http://127.0.0.1:5173`。

如果用 Docker：

```powershell
docker compose up -d --build
docker ps --filter "name=labelops-studio-app"
```

说明：
- Docker 访问地址是 `http://localhost:3000`。
- 期望容器 `labelops-studio-app` 状态为 healthy。

## 2. 打开页面

浏览器打开：

```text
http://localhost:3000
```

如果使用 dev 模式，则打开 `npm run dev` 输出的前端地址。

讲解点：
- 左侧是当前角色菜单。
- 顶部右侧可切换 `admin / annotator / reviewer`。
- 页面已标注 `Demo 身份模拟`，说明当前不是生产登录系统。
- 顶部日期使用运行时真实日期。
- 后端通过 `X-User-Role` 和 `X-Username` 做 demo 权限判断。

## 3. Admin 创建数据集

操作：
1. 确认顶部角色是 `admin`。
2. 点击左侧“数据集管理”。
3. 点击“新建数据集”。
4. 在弹窗中输入：

```text
数据集名称：面试演示数据集
描述：用于现场演示 Admin 导入、Annotator 标注、Reviewer 复审和导出
```

5. 点击“创建”。

讲解点：
- 这里是正式 modal，不再使用浏览器原生 prompt。
- 创建成功会有 toast 反馈。
- 数据集创建走真实后端 API：`POST /api/datasets`。

## 4. Admin 导入 JSONL

操作：
1. 在刚创建的数据集行点击“导入”。
2. 在 JSONL textarea 中粘贴：

```jsonl
{"input":"用户问：退款什么时候到账？","referenceAnswer":"说明退款通常在 1-3 个工作日到账。","modelAnswer":"退款一般会在 1-3 个工作日内原路退回，请留意账户通知。"}
{"modelAnswer":"这一行缺少 input，用于演示错误行展示。"}
```

3. 弹窗会显示待导入行数。
4. 点击“导入 JSONL”。

讲解点：
- 第一行合法，会导入成功。
- 第二行缺少 `input`，弹窗会展示错误行。
- 导入结果会显示 `imported` 和 `errors`，同时有 toast 反馈。
- 后端 API：`POST /api/tasks/import-jsonl`。

## 5. Annotator 切换角色并完成标注

操作：
1. 顶部角色切换为 `annotator`。
2. 进入“标注工作台”。
3. 在左侧队列选择刚导入或任意未标注任务。
4. 查看：
   - `input`
   - `referenceAnswer`
   - `modelAnswer`
5. 选择分数，例如 `1`。
6. comment 填写：

```text
回答覆盖了退款时效，表达清晰。
```

7. 点击“提交标注”。

讲解点：
- 标注只允许处理 `unlabeled` 任务。
- 提交期间按钮会 disabled，避免重复提交。
- 提交成功后任务状态变为 `labeled`，并出现成功 toast。
- 支持快捷键辅助标注。
- 后端 API：`POST /api/annotations`。

## 6. Reviewer 切换角色并完成复审

操作：
1. 顶部角色切换为 `reviewer`。
2. 进入“复审工作台”。
3. 选择刚标注后的任务。
4. 查看任务内容和标注结果。
5. 选择 `approve`。
6. review comment 填写：

```text
复审通过，可进入 reviewed 导出集。
```

7. 点击“保存复审”。

讲解点：
- 复审只允许处理 `labeled` 任务。
- 提交期间按钮会 disabled。
- `approve` 后状态变为 `reviewed`。
- `reject` 后状态变为 `rejected`。
- `needs_fix` 后状态回到 `unlabeled`，可重新进入标注流程。
- 后端 API：`POST /api/reviews`。

## 7. Admin 查看统计

操作：
1. 顶部角色切换回 `admin`。
2. 打开“仪表盘”或“质检统计”。

讲解点：
- 可以看到总任务数、状态分布、平均分、通过率、拒绝率等。
- 统计卡片使用实时统计，不再展示没有数据源的“较昨日”指标。
- 趋势图已明确标注为“示例趋势”，后续产品化可接历史快照或事件日志。
- 统计 API：`GET /api/stats/dashboard`。

## 8. Admin 导出 reviewed JSONL

操作：
1. 打开“导出中心”。
2. 选择刚才的数据集。
3. 确认只导出 reviewed 任务。
4. 查看字段预览。
5. 点击“下载 JSONL”。

讲解点：
- 导出只包含 `status = reviewed` 的任务。
- 下载会有 toast 反馈。
- 导出字段包含：
  - `input`
  - `referenceAnswer`
  - `modelAnswer`
  - `score`
  - `annotationComment`
  - `reviewDecision`
  - `reviewComment`
- 后端 API：`GET /api/exports/reviewed-jsonl`。

## 9. 展示测试命令

执行：

```powershell
npm run verify
```

讲解点：
- 后端 Vitest：5 个测试文件，18 个测试。
- 前端 Vitest：5 个测试文件，18 个测试。
- 前端 build 和后端 build。
- 自动启动临时生产服务。
- 真实 HTTP smoke flow 覆盖创建数据集、导入、标注、复审、导出。

如果现场时间不够，可以打开 `handoff/VERIFICATION-REPORT.md` 展示最近一次结果。

## 10. 展示 Docker 启动

执行或展示：

```powershell
docker compose up -d --build
docker ps --filter "name=labelops-studio-app"
```

讲解点：
- 单容器同时托管后端 API 和前端静态资源。
- 容器健康检查为 `/api/datasets`。
- SQLite 数据存储在 Docker volume `labelops-data` 中。

## 11. 展示交接包与验证报告

建议依次打开：

```text
handoff/HANDOFF-README.md
handoff/REQUIREMENT-CHECKLIST.md
handoff/VERIFICATION-REPORT.md
handoff/PRODUCTIZATION-HANDOFF.md
```

讲解点：
- `HANDOFF-README.md` 是陌生开发者入口。
- `REQUIREMENT-CHECKLIST.md` 对照原始题目逐项说明实现情况。
- `VERIFICATION-REPORT.md` 记录测试、构建、Docker 和页面手测结果。
- `PRODUCTIZATION-HANDOFF.md` 说明下一阶段应该增量产品化，不要推翻已有实现。

## 12. 收尾说明

可以总结：

> 当前版本已经完成题目要求的主流程和工程化交付闭环，适合面试 Demo 和后续产品化起点。下一阶段重点不是重写，而是接真实登录、文件上传、审计日志、生产数据库、真实趋势数据和更完整的反馈体系。
