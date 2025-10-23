# n8n 项目技术架构文档

## 项目概述

**n8n** 是一个开源的工作流自动化平台，采用 TypeScript 开发，使用 Monorepo 架构管理。它为技术团队提供了代码的灵活性和无代码的速度，支持 400+ 集成、原生 AI 能力，并采用 fair-code 许可证。

- **项目版本**: 1.117.0
- **许可证**: Sustainable Use License + n8n Enterprise License (fair-code)
- **仓库结构**: pnpm workspaces + Turbo 构建编排
- **Node.js 版本**: >=22.16
- **包管理器**: pnpm >=10.18.3

---

## 核心技术栈

### 前端技术栈
- **框架**: Vue 3.5.13 + TypeScript 5.9.2
- **构建工具**: Vite (使用 rolldown-vite)
- **状态管理**: Pinia 2.2.4
- **路由**: Vue Router 4.5.0
- **国际化**: Vue I18n 11.1.2
- **UI 组件库**: Element Plus 2.4.3
- **代码编辑器**: CodeMirror 6.x
- **工作流可视化**: @vue-flow/core 1.45.0 + @dagrejs/dagre
- **图表**: Chart.js 4.x + vue-chartjs
- **样式**: SCSS + CSS Variables
- **测试**: Vitest 3.1.3 + @testing-library/vue
- **错误监控**: @sentry/vue 9.42.1

### 后端技术栈
- **运行时**: Node.js 20.19-24.x
- **框架**: Express 5.1.0
- **语言**: TypeScript 5.9.2
- **ORM**: TypeORM 0.3.20-14 (自定义版本 @n8n/typeorm)
- **数据库支持**: SQLite / PostgreSQL / MySQL / MariaDB
- **任务队列**: Bull 4.16.4 (基于 Redis)
- **缓存**: cache-manager 5.2.3 + ioredis 5.3.2
- **认证**: 
  - JWT (jsonwebtoken 9.0.2)
  - OAuth 1.0a & 2.0
  - SAML (samlify 2.10.0)
  - LDAP (ldapts 4.2.6)
  - OpenID Connect (openid-client 6.5.0)
- **安全**: 
  - helmet 8.1.0
  - csrf 3.1.0
  - express-rate-limit 7.5.0
  - bcryptjs 2.4.3
- **监控**: 
  - @sentry/node 9.42.1
  - prom-client 15.1.3 (Prometheus metrics)
  - express-prom-bundle 8.0.0
- **测试**: Jest 29.6.2 + Playwright (E2E)
- **依赖注入**: 自研 @n8n/di

### AI/LangChain 集成
- **LangChain Core**: 0.3.68
- **LangChain OpenAI**: 0.6.16
- **LangChain Anthropic**: 0.3.26
- **LangChain Community**: 0.3.50
- **AI Assistant SDK**: @n8n_io/ai-assistant-sdk 1.17.0

### 开发工具链
- **构建编排**: Turbo 2.5.4
- **代码格式化**: Biome 1.9.0 + Prettier 3.3.3
- **代码检查**: ESLint 9.29.0 (自定义配置)
- **样式检查**: Stylelint (自定义配置)
- **Git Hooks**: lefthook 1.7.15
- **类型检查**: TypeScript strict mode
- **打包工具**: 
  - tsdown 0.15.6 (后端)
  - Vite (前端)
  - tsc-alias (路径别名处理)

### 基础设施
- **容器化**: Docker (多阶段构建)
- **基础镜像**: Alpine 3.22.0 + Node.js 22.21.0
- **任务运行器**: task-runner-launcher (Go 实现)
- **文件监控**: @parcel/watcher 2.5.1
- **进程管理**: tini (Docker entrypoint)

---

## Monorepo 包结构

### 核心包 (packages/)

#### 1. **workflow** - 工作流核心
- **路径**: `packages/workflow`
- **版本**: 1.114.0
- **职责**: 工作流基础代码、类型定义、表达式解析
- **导出**: ESM + CJS 双模式
- **关键依赖**:
  - jmespath 0.16.0 (表达式查询)
  - luxon 3.4.4 (日期时间处理)
  - zod 3.25.67 (数据验证)
  - esprima-next 5.8.4 (JavaScript 解析)

#### 2. **core** - 执行引擎
- **路径**: `packages/core`
- **版本**: 1.116.0
- **职责**: 工作流执行引擎、节点执行上下文、数据转换
- **关键功能**:
  - 节点执行协调
  - 数据流转换
  - 凭证管理
  - 文件处理 (file-type, mime-types)
  - SSH 连接 (ssh2)
  - S3 集成 (@aws-sdk/client-s3)

#### 3. **cli** - 主应用服务器
- **路径**: `packages/cli`
- **版本**: 1.117.0 (主包名: n8n)
- **职责**: 
  - Express REST API 服务器
  - CLI 命令行工具
  - 数据库迁移
  - 用户管理
  - 工作流调度
  - Webhook 处理
  - Worker 进程管理
- **关键模块**:
  - `src/server.ts` - Express 服务器主入口
  - `src/controllers/` - REST API 控制器 (48个)
  - `src/services/` - 业务逻辑服务 (61个)
  - `src/databases/` - 数据库实体和迁移
  - `src/webhooks/` - Webhook 处理
  - `src/scaling/` - 分布式扩展
  - `src/task-runners/` - 任务运行器管理
  - `src/sso.ee/` - 企业版 SSO
  - `src/ldap.ee/` - 企业版 LDAP
  - `src/license/` - 许可证管理
- **测试策略**:
  - SQLite (默认)
  - PostgreSQL (带 schema 支持)
  - MariaDB
  - MySQL

#### 4. **editor-ui** - 前端应用
- **路径**: `packages/frontend/editor-ui`
- **版本**: 1.117.0
- **职责**: 
  - 工作流可视化编辑器
  - 节点配置界面
  - 执行历史查看
  - 用户管理界面
- **构建配置**:
  - 开发服务器: http://localhost:8080
  - API 代理: http://localhost:5678
  - 覆盖率构建支持
- **关键依赖**:
  - Vue 3 生态全家桶
  - CodeMirror 6 (代码编辑)
  - Vue Flow (工作流图形)
  - Element Plus (UI 组件)
  - ag-grid-vue3 (数据表格)

#### 5. **nodes-base** - 内置节点库
- **路径**: `packages/nodes-base`
- **职责**: 400+ 内置集成节点
- **节点类型**:
  - 触发器节点 (Trigger)
  - 操作节点 (Action)
  - 转换节点 (Transform)
  - 流程控制节点 (Flow Control)

#### 6. **@n8n/nodes-langchain** - AI 节点
- **路径**: `packages/@n8n/nodes-langchain`
- **职责**: LangChain 集成、AI Agent、向量数据库
- **支持的 AI 服务**:
  - OpenAI
  - Anthropic
  - 本地模型
  - 向量存储

### 共享包 (@n8n/)

#### 核心共享库
- **@n8n/api-types**: 前后端共享的 TypeScript 接口
- **@n8n/config**: 集中式配置管理 (convict)
- **@n8n/constants**: 全局常量定义
- **@n8n/errors**: 统一错误类型 (UnexpectedError, OperationalError, UserError)
- **@n8n/di**: 依赖注入容器 (IoC)
- **@n8n/decorators**: TypeScript 装饰器
- **@n8n/permissions**: 权限管理系统
- **@n8n/utils**: 通用工具函数

#### 数据库层
- **@n8n/db**: 
  - TypeORM 实体定义
  - 数据库迁移
  - Repository 层
  - 支持多数据库

#### 前端共享库
- **@n8n/design-system**: Vue 组件库 (Storybook)
- **@n8n/i18n**: 国际化文本
- **@n8n/composables**: Vue Composables
- **@n8n/stores**: Pinia 状态管理
- **@n8n/rest-api-client**: API 客户端

#### 开发工具
- **@n8n/node-dev**: 节点开发 CLI
- **@n8n/create-node**: 节点脚手架
- **@n8n/eslint-config**: ESLint 配置
- **@n8n/stylelint-config**: Stylelint 配置
- **@n8n/typescript-config**: TypeScript 配置
- **@n8n/vitest-config**: Vitest 配置

#### 特殊功能包
- **@n8n/task-runner**: JavaScript 任务运行器
- **@n8n/task-runner-python**: Python 任务运行器
- **@n8n/client-oauth2**: OAuth 2.0 客户端
- **@n8n/imap**: IMAP 邮件处理
- **@n8n/codemirror-lang**: 自定义 CodeMirror 语言
- **@n8n/codemirror-lang-sql**: SQL 语法高亮
- **@n8n/json-schema-to-zod**: JSON Schema 转 Zod
- **@n8n/ai-workflow-builder.ee**: 企业版 AI 工作流构建器

#### 测试工具
- **@n8n/backend-test-utils**: 后端测试工具
- **@n8n/benchmark**: 性能基准测试

---

## 架构模式

### 1. 依赖注入 (DI)
使用自研的 `@n8n/di` 实现 IoC 容器：
```typescript
// 服务注册
@Service()
class WorkflowService {
  constructor(
    private workflowRepository: WorkflowRepository,
    private executionService: ExecutionService
  ) {}
}

// 控制器注入
@RestController()
class WorkflowController {
  constructor(private workflowService: WorkflowService) {}
}
```

### 2. Controller-Service-Repository
后端采用分层架构：
- **Controller**: 处理 HTTP 请求/响应
- **Service**: 业务逻辑
- **Repository**: 数据访问 (TypeORM)

### 3. 事件驱动架构
内部事件总线用于解耦通信：
- 工作流执行事件
- 用户操作事件
- 系统监控事件

### 4. 上下文执行模式
不同节点类型有不同的执行上下文：
- **Trigger Context**: 触发器节点
- **Execute Context**: 普通节点
- **Webhook Context**: Webhook 节点
- **Poll Context**: 轮询节点

### 5. 前端状态管理
Pinia stores 管理应用状态：
- `useWorkflowsStore`: 工作流状态
- `useUIStore`: UI 状态
- `useSettingsStore`: 设置
- `useCredentialsStore`: 凭证管理

### 6. 设计系统
`@n8n/design-system` 集中管理：
- 可复用 Vue 组件
- 设计令牌 (Design Tokens)
- CSS 变量
- 组件文档 (Storybook)

---

## 开发工作流

### 本地开发命令

```bash
# 安装依赖
pnpm install

# 完整构建
pnpm build > build.log 2>&1

# 开发模式 (全栈)
pnpm dev

# 仅后端开发
pnpm dev:be

# 仅前端开发
pnpm dev:fe

# AI 节点开发
pnpm dev:ai

# 启动 n8n
pnpm start

# 测试
pnpm test                 # 所有测试
pnpm test:affected        # 受影响的测试
pnpm dev:e2e             # E2E 测试

# 代码质量
pnpm lint                 # 检查代码
pnpm lint:fix            # 修复代码
pnpm typecheck           # 类型检查
pnpm format              # 格式化代码
```

### 包级别开发

```bash
# 进入特定包
cd packages/cli

# 包级别命令
pnpm build
pnpm dev
pnpm test
pnpm lint
pnpm typecheck
```

### 数据库测试

```bash
# SQLite (默认)
pnpm test:sqlite

# PostgreSQL
pnpm test:postgres

# MySQL
pnpm test:mysql

# MariaDB
pnpm test:mariadb
```

---

## 构建系统

### Turbo 配置
`turbo.json` 定义了构建任务依赖：
- **build**: 依赖上游包构建
- **typecheck**: 依赖上游类型检查和构建
- **lint**: 依赖构建和 eslint-config
- **test**: 依赖构建，输出覆盖率
- **dev/watch**: 持久化任务，不缓存

### 构建输出
- **后端**: `dist/` (CommonJS)
- **前端**: `dist/` (ESM + 静态资源)
- **workflow**: `dist/esm/` + `dist/cjs/` (双模式)

### 类型生成
- TypeScript 编译生成 `.d.ts`
- `tsc-alias` 处理路径别名
- Vue 组件使用 `vue-tsc`

---

## 部署架构

### Docker 部署
多阶段构建 (`docker/images/n8n/Dockerfile`):
1. **system-deps**: 系统依赖
2. **app-artifact-processor**: 应用构建产物
3. **launcher-downloader**: 任务运行器启动器
4. **runtime**: 最终运行镜像

```dockerfile
# 基础镜像
FROM n8nio/base:22.21.0

# 暴露端口
EXPOSE 5678/tcp

# 入口点
ENTRYPOINT ["tini", "--", "/docker-entrypoint.sh"]
```

### 环境变量
- `NODE_ENV=production`
- `N8N_RELEASE_TYPE=dev|stable`
- `DB_TYPE=sqlite|postgresdb|mysqldb|mariadb`
- `DB_POSTGRESDB_SCHEMA` (PostgreSQL schema)
- `DB_TABLE_PREFIX` (表前缀)
- `N8N_LOG_LEVEL` (日志级别)

### 扩展模式
- **单机模式**: 所有功能在一个进程
- **Worker 模式**: 独立 worker 进程执行任务
- **Webhook 模式**: 独立 webhook 处理进程
- **分布式模式**: 多实例 + Redis 队列

---

## 数据库架构

### 支持的数据库
1. **SQLite** (默认，开发/小规模)
2. **PostgreSQL** (推荐生产环境)
3. **MySQL** (生产环境)
4. **MariaDB** (生产环境)

### 核心表 (示例)
- `workflow_entity`: 工作流定义
- `execution_entity`: 执行记录
- `credentials_entity`: 凭证存储
- `user`: 用户表
- `role`: 角色表
- `settings`: 系统设置
- `webhook_entity`: Webhook 配置
- `tag_entity`: 标签系统

### 迁移管理
- TypeORM 迁移系统
- 按数据库类型分离迁移文件
- 自动迁移 + 手动迁移支持

---

## 安全特性

### 认证方式
- **本地认证**: Email + Password (bcrypt)
- **JWT**: Token-based 认证
- **OAuth 2.0**: 第三方登录
- **SAML**: 企业 SSO
- **LDAP**: 企业目录集成
- **MFA**: 双因素认证 (otpauth)

### 安全措施
- **CSRF 保护**: csrf 3.1.0
- **速率限制**: express-rate-limit
- **XSS 防护**: xss 1.0.15
- **Helmet**: 安全头设置
- **凭证加密**: 数据库加密存储
- **权限系统**: RBAC (Role-Based Access Control)

### 企业版安全 (EE)
- **SSO**: 单点登录
- **LDAP**: 企业目录
- **审计日志**: 操作审计
- **高级权限**: 细粒度权限控制

---

## 监控与可观测性

### 日志系统
- **Winston 3.14.2**: 结构化日志
- **日志级别**: error, warn, info, debug, verbose
- **日志输出**: Console + File

### 指标监控
- **Prometheus**: prom-client 15.1.3
- **Express 集成**: express-prom-bundle
- **自定义指标**: 工作流执行、节点性能

### 错误追踪
- **Sentry**: 前后端错误收集
- **Source Maps**: 生产环境错误定位

### 分析
- **PostHog**: 产品分析和特性标志
- **RudderStack**: 事件追踪

---

## 测试策略

### 单元测试
- **后端**: Jest + jest-mock-extended
- **前端**: Vitest + @testing-library/vue
- **节点测试**: JSON-based 测试用例

### 集成测试
- **数据库集成**: 多数据库测试套件
- **API 集成**: supertest
- **Mock 服务**: nock

### E2E 测试
- **Playwright**: 新的 E2E 框架
- **Cypress**: 旧的 E2E (正在迁移)
- **测试命令**: `pnpm dev:e2e`

### 测试覆盖率
- **Jest Coverage**: 单元测试覆盖率
- **Vitest Coverage**: 前端覆盖率
- **Istanbul**: 代码覆盖率工具

---

## 性能优化

### 前端优化
- **代码分割**: Vite 动态导入
- **懒加载**: Vue Router 懒加载
- **虚拟滚动**: vue-virtual-scroller
- **Web Workers**: Comlink 4.4.1
- **Tree Shaking**: ESM + Vite

### 后端优化
- **连接池**: 数据库连接池
- **缓存**: Redis + cache-manager
- **任务队列**: Bull (Redis-based)
- **并发控制**: p-limit

### 构建优化
- **Turbo Cache**: 增量构建
- **并行构建**: Turbo 并行任务
- **依赖缓存**: pnpm store

---

## 扩展性

### 节点开发
```bash
# 创建新节点
pnpm --filter=@n8n/create-node create

# 节点开发工具
pnpm --filter=@n8n/node-dev dev
```

### 自定义节点结构
- `nodes/`: 节点实现
- `credentials/`: 凭证定义
- `package.json`: 节点元数据

### 社区节点
- **npm 发布**: 社区节点包
- **扫描工具**: @n8n/scan-community-package
- **安全检查**: 社区节点安全扫描

---

## CI/CD

### GitHub Actions
- **构建检查**: 代码构建验证
- **测试**: 单元测试 + E2E 测试
- **类型检查**: TypeScript 严格检查
- **Lint**: ESLint + Stylelint
- **覆盖率**: Codecov 集成
- **Docker 构建**: 多平台镜像

### 发布流程
- **版本管理**: Semantic Versioning
- **Changelog**: 自动生成
- **Docker 发布**: docker.n8n.io
- **npm 发布**: 各个包独立发布

---

## 开发规范

### TypeScript 规范
- **禁止 `any`**: 使用 `unknown` 或具体类型
- **避免 `as` 断言**: 使用类型守卫
- **共享接口**: 定义在 `@n8n/api-types`

### 错误处理
- **弃用 `ApplicationError`**
- **使用新错误类**: `UnexpectedError`, `OperationalError`, `UserError`
- **包级别导入**: 从对应包导入错误类

### 前端规范
- **强制 i18n**: 所有 UI 文本必须国际化
- **CSS 变量**: 禁止硬编码 px 值
- **data-test-id**: 单一值，无空格
- **组件复用**: 纯组件放入 `@n8n/design-system`

### 测试规范
- **包内测试**: 在包目录内运行测试
- **Mock 外部依赖**: 单元测试必须 mock
- **确认测试用例**: 编写前与用户确认
- **类型检查**: 提交前必须运行 `typecheck`

### Git 规范
- **分支命名**: 使用 Linear ticket 建议的名称
- **PR 模板**: 遵循 `.github/pull_request_template.md`
- **PR 标题**: 遵循 `.github/pull_request_title_conventions.md`
- **Linear 关联**: PR 描述中引用 Linear ticket

---

## 关键文件路径

### 配置文件
- `/package.json` - 根 package.json
- `/pnpm-workspace.yaml` - pnpm workspace 配置
- `/turbo.json` - Turbo 构建配置
- `/tsconfig.json` - 根 TypeScript 配置
- `/.npmrc` - npm 配置
- `/lefthook.yml` - Git hooks 配置
- `/biome.jsonc` - Biome 格式化配置

### 文档
- `/README.md` - 项目说明
- `/CLAUDE.md` - AI 辅助开发指南
- `/CONTRIBUTING.md` - 贡献指南
- `/CHANGELOG.md` - 变更日志
- `/LICENSE.md` - 主许可证
- `/LICENSE_EE.md` - 企业版许可证

### 核心代码
- `/packages/cli/src/server.ts` - Express 服务器
- `/packages/cli/bin/n8n` - CLI 入口
- `/packages/workflow/src/` - 工作流核心
- `/packages/core/src/` - 执行引擎
- `/packages/frontend/editor-ui/src/` - 前端应用

### 构建产物
- `/packages/*/dist/` - 编译输出
- `/packages/frontend/editor-ui/.build/` - 前端构建缓存

---

## 外部服务集成

### 云服务
- **AWS**: S3 存储、Secrets Manager
- **Azure**: Key Vault、Identity
- **Google Cloud**: Secret Manager

### 第三方服务
- **Sentry**: 错误追踪
- **PostHog**: 产品分析
- **RudderStack**: 事件追踪
- **License SDK**: 许可证验证

### 开发工具
- **Linear**: 任务管理
- **GitHub**: 代码托管 + CI/CD
- **Docker Hub**: 镜像托管

---

## 性能指标

### 构建性能
- **增量构建**: Turbo 缓存加速
- **并行构建**: 多包并行编译
- **类型检查**: 独立于构建流程

### 运行时性能
- **冷启动**: < 5s (SQLite)
- **工作流执行**: 毫秒级节点执行
- **并发执行**: 基于 Bull 队列

### 前端性能
- **首屏加载**: < 2s (gzip)
- **代码分割**: 按路由分割
- **懒加载**: 组件按需加载

---

## 未来规划

### 技术演进
- **Playwright 迁移**: 完全替代 Cypress
- **Vue 3 优化**: 持续优化 Vue 3 特性
- **TypeScript 严格模式**: 全面启用 strict
- **Biome 迁移**: 逐步替代 ESLint/Prettier

### 功能增强
- **AI 能力**: 更多 LangChain 集成
- **性能优化**: 大规模工作流优化
- **企业功能**: 更多企业级特性
- **社区生态**: 更丰富的社区节点

---

## 参考资源

### 官方文档
- **文档**: https://docs.n8n.io
- **集成**: https://n8n.io/integrations
- **工作流模板**: https://n8n.io/workflows
- **社区论坛**: https://community.n8n.io

### 开发资源
- **GitHub**: https://github.com/n8n-io/n8n
- **贡献指南**: CONTRIBUTING.md
- **开发指南**: CLAUDE.md
- **API 文档**: OpenAPI 规范

### 学习资源
- **社区教程**: https://community.n8n.io/c/tutorials/28
- **AI 指南**: https://docs.n8n.io/advanced-ai/
- **视频教程**: YouTube 频道

---

## 总结

n8n 是一个技术栈先进、架构清晰的现代化工作流自动化平台。其 Monorepo 架构、TypeScript 全栈、Vue 3 前端、Express 后端、TypeORM 数据层，以及完善的 CI/CD 和测试体系，为开发者提供了优秀的开发体验。

**核心优势**:
- ✅ 类型安全的全栈 TypeScript
- ✅ 模块化的 Monorepo 架构
- ✅ 现代化的前端技术栈 (Vue 3 + Vite)
- ✅ 灵活的后端架构 (DI + 分层设计)
- ✅ 多数据库支持
- ✅ 完善的测试覆盖
- ✅ 企业级安全特性
- ✅ 可扩展的节点系统
- ✅ 活跃的社区生态

**适用场景**:
- 工作流自动化
- API 集成
- 数据转换
- AI Agent 构建
- 企业流程自动化
- DevOps 自动化

---

*文档版本: 1.0*  
*最后更新: 2025-01-22*  
*基于 n8n v1.117.0*
