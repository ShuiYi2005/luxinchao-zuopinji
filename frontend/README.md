# LabelOps Studio

LabelOps Studio 是一个面向 AI 数据团队的数据标注与质检前端。项目使用 React + TypeScript + Vite，开发和生产默认连接真实后端 API；测试环境仍保留 mock service。

## 安装依赖

```bash
npm install
```

## 启动开发环境

```bash
npm run dev
```

默认会启动在 Vite 输出的本地地址，例如 `http://127.0.0.1:5173/`。开发模式通过 Vite proxy 将 `/api` 转发到 `http://localhost:3000`。

## 构建与测试

```bash
npm test -- --run
npm run build
```

## 角色能力

- `admin`：查看仪表盘、数据集管理、任务中心、质检统计和导出中心。
- `annotator`：进入三栏标注工作台，对 `unlabeled` 任务选择 `-1 / 0 / 1` 分数并提交标注。
- `reviewer`：进入三栏复审工作台，对 `labeled` 任务选择 `approve / reject / needs_fix` 并保存复审。

## 状态流转

- `unlabeled -> labeled`：标注员提交 annotation。
- `labeled -> reviewed`：复审员选择 `approve`。
- `labeled -> rejected`：复审员选择 `reject`。
- `labeled -> unlabeled`：复审员选择 `needs_fix`。

统计卡片、状态分布和导出预览会根据前端 state 实时更新。

## 数据来源

默认数据由后端 seed 初始化：

- 3 个 datasets。
- 22 个 tasks，覆盖 `unlabeled / labeled / reviewed / rejected` 四种状态。
- annotation 和 review 示例数据。

`src/mockData.ts` 仅用于测试和显式 `VITE_USE_MOCK=true` 的本地 mock 模式。

## 后端对接边界

- `src/types/domain.ts`：统一维护 `Dataset / Task / Annotation / Review` 等领域类型。
- `src/api/labelopsApi.ts`：真实后端 API 客户端和身份请求头注入。
- `src/services/labelopsService.ts`：页面唯一使用的数据服务入口，负责 HTTP/mock 切换和快照刷新。
- `src/mockData.ts`：仅被 mock service 使用，页面组件不直接读取 mock data。

## 前端功能

- 数据集导入、新建、删除等按钮会调用真实后端 API。
- 标注提交、复审提交、状态流转、统计更新和 reviewed JSONL 下载是端到端交互。
- JSONL 导出使用后端 reviewed JSONL 接口，并通过浏览器 Blob 下载。
