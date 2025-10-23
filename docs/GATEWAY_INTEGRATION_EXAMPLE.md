# 网关自动认证集成示例

## 完整集成步骤

### 步骤 1：在 server.ts 中集成中间件

找到 `/packages/cli/src/server.ts` 文件，按以下方式修改：

```typescript
// 在文件顶部添加导入
import { createGatewayAutoAuthMiddleware } from '@/middlewares/gateway-auto-auth.middleware';

// 在 Server 类的 configureMiddlewares 方法中添加
@Service()
export class Server extends AbstractServer {
    // ... 现有代码 ...

    private async configureMiddlewares() {
        // ... 现有的中间件配置 ...

        // 在这里添加 cookie parser（如果还没有）
        this.app.use(cookieParser());

        // ⭐ 添加网关自动认证中间件
        // 重要：必须在 ControllerRegistry 之前，在 cookieParser 之后
        this.app.use(createGatewayAutoAuthMiddleware());

        // ... 其他中间件和路由配置 ...
    }
}
```

### 步骤 2：修改中间件导出

确保中间件可以被正确导入，在 `/packages/cli/src/middlewares/index.ts` 中添加：

```typescript
export { createGatewayAutoAuthMiddleware } from './gateway-auto-auth.middleware';
```

### 步骤 3：环境变量配置（推荐）

创建 `.env` 文件或修改现有环境变量：

```bash
# 启用网关自动认证
N8N_GATEWAY_AUTO_AUTH_ENABLED=true

# 网关用户 ID Header 名称（小写）
N8N_GATEWAY_USER_ID_HEADER=x-gateway-user-id

# 固定密码（请使用强密码）
N8N_GATEWAY_FIXED_PASSWORD=your-secure-password-here

# 默认邮箱后缀
N8N_GATEWAY_EMAIL_SUFFIX=@gateway.local
```

### 步骤 4：优化中间件以支持环境变量

修改 `/packages/cli/src/middlewares/gateway-auto-auth.middleware.ts`：

```typescript
import { Logger } from '@n8n/backend-common';
import type { AuthenticatedRequest } from '@n8n/db';
import { User, UserRepository, GLOBAL_MEMBER_ROLE } from '@n8n/db';
import { Container } from '@n8n/di';
import type { NextFunction, Response } from 'express';
import { randomString } from 'n8n-workflow';

import { AuthService } from '@/auth/auth.service';
import config from '@/config';

// 从环境变量读取配置
const GATEWAY_AUTO_AUTH_ENABLED = process.env.N8N_GATEWAY_AUTO_AUTH_ENABLED === 'true';
const GATEWAY_USER_ID_HEADER = (process.env.N8N_GATEWAY_USER_ID_HEADER || 'x-gateway-user-id').toLowerCase();
const FIXED_PASSWORD = process.env.N8N_GATEWAY_FIXED_PASSWORD || 'gateway-auto-auth-password-2024';
const DEFAULT_EMAIL_SUFFIX = process.env.N8N_GATEWAY_EMAIL_SUFFIX || '@gateway.local';

export const createGatewayAutoAuthMiddleware = () => {
	const logger = Container.get(Logger);
	const authService = Container.get(AuthService);
	const userRepository = Container.get(UserRepository);

	return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
		try {
			// 检查是否启用
			if (!GATEWAY_AUTO_AUTH_ENABLED) {
				return next();
			}

			// 检查是否已经认证
			if (req.user) {
				logger.debug('User already authenticated, skipping gateway auto-auth');
				return next();
			}

			// 读取网关用户 ID
			const gatewayUserId = req.headers[GATEWAY_USER_ID_HEADER] as string | undefined;

			if (!gatewayUserId) {
				logger.debug('No gateway user ID found in header, skipping auto-auth');
				return next();
			}

			logger.debug(`Gateway user ID detected: ${gatewayUserId}`);

			// 查找或创建用户
			const user = await findOrCreateGatewayUser(gatewayUserId, userRepository, logger);

			// 签发 JWT Cookie
			authService.issueCookie(res, user, false, req.browserId);

			// 附加用户到请求
			req.user = user;

			logger.info(`Gateway user auto-authenticated: ${user.email}`);

			next();
		} catch (error) {
			logger.error('Gateway auto-auth middleware error:', error);
			next();
		}
	};
};

async function findOrCreateGatewayUser(
	gatewayUserId: string,
	userRepository: UserRepository,
	logger: Logger,
): Promise<User> {
	// 方案 A：使用 settings 字段查找
	const users = await userRepository.find({
		relations: ['role'],
	});

	const existingUser = users.find(
		(u) => u.settings && (u.settings as any).gatewayUserId === gatewayUserId,
	);

	if (existingUser) {
		logger.debug(`Existing gateway user found: ${existingUser.email}`);
		return existingUser;
	}

	// 创建新用户
	logger.info(`Creating new gateway user for ID: ${gatewayUserId}`);

	const email = generateEmailFromGatewayId(gatewayUserId);

	// 检查邮箱冲突
	const existingUserByEmail = await userRepository.findOne({
		where: { email },
		relations: ['role'],
	});

	if (existingUserByEmail) {
		// 更新现有用户的 settings
		existingUserByEmail.settings = {
			...existingUserByEmail.settings,
			gatewayUserId,
		};
		await userRepository.save(existingUserByEmail);
		logger.info(`Updated existing user with gateway ID: ${email}`);
		return existingUserByEmail;
	}

	// 创建新用户
	const { user: newUser } = await userRepository.createUserWithProject({
		email,
		password: FIXED_PASSWORD,
		firstName: 'Gateway',
		lastName: `User ${gatewayUserId}`,
		role: GLOBAL_MEMBER_ROLE,
		settings: {
			gatewayUserId,
		},
	});

	logger.info(`New gateway user created: ${newUser.email}`);

	return newUser;
}

function generateEmailFromGatewayId(gatewayUserId: string): string {
	const cleanId = gatewayUserId.toLowerCase().replace(/[^a-z0-9-_.]/g, '-');
	return `${cleanId}${DEFAULT_EMAIL_SUFFIX}`;
}

export function isGatewayUserPassword(password: string): boolean {
	return password === FIXED_PASSWORD;
}
```

## 完整的 server.ts 修改示例

以下是在 `server.ts` 中集成的完整示例（基于当前代码结构）：

```typescript
// packages/cli/src/server.ts

import { inDevelopment, inProduction } from '@n8n/backend-common';
import { SecurityConfig } from '@n8n/config';
import { Time } from '@n8n/constants';
import type { APIRequest } from '@n8n/db';
import { Container, Service } from '@n8n/di';
import cookieParser from 'cookie-parser';
import express from 'express';
import { access as fsAccess } from 'fs/promises';
import helmet from 'helmet';
import isEmpty from 'lodash/isEmpty';
import { InstanceSettings, installGlobalProxyAgent } from 'n8n-core';
import { jsonParse } from 'n8n-workflow';
import { resolve } from 'path';

import { AbstractServer } from '@/abstract-server';
import { AuthService } from '@/auth/auth.service';
import { CLI_DIR, EDITOR_UI_DIST_DIR, inE2ETests } from '@/constants';
import { ControllerRegistry } from '@/controller.registry';
import { CredentialsOverwrites } from '@/credentials-overwrites';
import { MessageEventBus } from '@/eventbus/message-event-bus/message-event-bus';
import { EventService } from '@/events/event.service';
import { LogStreamingEventRelay } from '@/events/relays/log-streaming.event-relay';
import type { ICredentialsOverwrite } from '@/interfaces';
import { isLdapEnabled } from '@/ldap.ee/helpers.ee';
import { LoadNodesAndCredentials } from '@/load-nodes-and-credentials';
import { handleMfaDisable, isMfaFeatureEnabled } from '@/mfa/helpers';
import { PostHogClient } from '@/posthog';
import { isApiEnabled, loadPublicApiVersions } from '@/public-api';
import { Push } from '@/push';
import * as ResponseHelper from '@/response-helper';
import type { FrontendService } from '@/services/frontend.service';

// ⭐ 添加网关自动认证中间件导入
import { createGatewayAutoAuthMiddleware } from '@/middlewares/gateway-auto-auth.middleware';

// ... 所有控制器导入 ...

import { ChatServer } from './chat/chat-server';
import { MfaService } from './mfa/mfa.service';
import { PubSubRegistry } from './scaling/pubsub/pubsub.registry';

@Service()
export class Server extends AbstractServer {
	private endpointPresetCredentials: string;
	private presetCredentialsLoaded: boolean;
	private frontendService?: FrontendService;

	constructor(
		private readonly loadNodesAndCredentials: LoadNodesAndCredentials,
		private readonly postHogClient: PostHogClient,
		private readonly eventService: EventService,
		private readonly instanceSettings: InstanceSettings,
	) {
		super();
		this.testWebhooksEnabled = true;
		this.webhooksEnabled = !this.globalConfig.endpoints.disableProductionWebhooksOnMainProcess;
	}

	async start() {
		// ... 现有的启动代码 ...

		await this.configure();

		// ... 其他启动逻辑 ...
	}

	private async configure() {
		// ... 现有配置代码 ...

		// 配置中间件
		this.configureMiddlewares();

		// ... 其他配置 ...
	}

	private configureMiddlewares() {
		// 基础中间件
		this.app.use(express.json({ limit: '16mb' }));
		this.app.use(express.urlencoded({ extended: false }));
		
		// Cookie parser
		this.app.use(cookieParser());

		// ⭐⭐⭐ 添加网关自动认证中间件 ⭐⭐⭐
		// 重要：必须在 cookieParser 之后，在路由注册之前
		this.app.use(createGatewayAutoAuthMiddleware());

		// 安全中间件
		if (inProduction) {
			this.app.use(helmet(/* ... */));
		}

		// CORS
		this.app.use(/* CORS 配置 */);

		// ... 其他中间件 ...
	}

	// ... 其他方法 ...
}
```

## 验证集成

### 1. 启动 n8n

```bash
cd /Users/sunkeysun/Projects/Open/n8n

# 设置环境变量
export N8N_GATEWAY_AUTO_AUTH_ENABLED=true
export N8N_GATEWAY_USER_ID_HEADER=x-gateway-user-id
export N8N_GATEWAY_FIXED_PASSWORD=test-password-123
export N8N_LOG_LEVEL=debug

# 构建并启动
pnpm build
pnpm start
```

### 2. 测试请求

```bash
# 测试 1：首次访问（自动注册）
curl -v http://localhost:5678/ \
  -H "X-Gateway-User-Id: user001" \
  -c cookies.txt

# 应该看到：
# - 200 响应
# - Set-Cookie header
# - 日志显示 "New gateway user created"

# 测试 2：再次访问（自动登录）
curl -v http://localhost:5678/rest/login \
  -H "X-Gateway-User-Id: user001"

# 应该看到：
# - 200 响应
# - 用户信息
# - 日志显示 "Existing gateway user found"

# 测试 3：检查用户创建
curl http://localhost:5678/rest/users \
  -H "X-Gateway-User-Id: user001" \
  -b cookies.txt
```

### 3. 检查日志

在日志中应该看到：

```
[DEBUG] Gateway user ID detected: user001
[INFO] Creating new gateway user for ID: user001
[INFO] New gateway user created: user001@gateway.local
[INFO] Gateway user auto-authenticated: user001@gateway.local
```

### 4. 检查数据库

```bash
# 连接到数据库
sqlite3 ~/.n8n/database.sqlite

# 查询创建的用户
SELECT id, email, firstName, lastName, settings 
FROM user 
WHERE email LIKE '%@gateway.local';

# 应该看到类似：
# user001@gateway.local | Gateway | User user001 | {"gatewayUserId":"user001"}
```

## 常见问题

### Q1: 中间件没有执行？

**检查**：
1. 确认 `N8N_GATEWAY_AUTO_AUTH_ENABLED=true`
2. 确认中间件在 `server.ts` 中正确注册
3. 检查中间件顺序（必须在 cookieParser 之后）

### Q2: 用户创建失败？

**检查**：
1. 数据库连接是否正常
2. 查看详细错误日志（`N8N_LOG_LEVEL=debug`）
3. 确认 UserRepository 可用

### Q3: Cookie 未设置？

**检查**：
1. `authService.issueCookie()` 是否被调用
2. 检查响应头是否有 `Set-Cookie`
3. 确认域名配置正确

## 下一步

1. **生产环境部署**
   - 配置强密码
   - 启用 HTTPS
   - 配置网关 IP 白名单

2. **监控和日志**
   - 添加 Prometheus 指标
   - 配置日志聚合
   - 设置告警规则

3. **性能优化**
   - 添加 Redis 缓存
   - 优化数据库查询
   - 实现用户信息预加载

4. **功能增强**
   - 支持用户信息同步
   - 支持角色映射
   - 实现单点登出
