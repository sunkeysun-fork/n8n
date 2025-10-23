# 网关自动认证集成方案

## 方案概述

实现网关统一认证后，用户首次访问 n8n 时自动注册/登录的功能。

### 工作流程

```mermaid
sequenceDiagram
    participant User as 用户
    participant Gateway as 网关
    participant N8N as n8n
    participant DB as 数据库

    User->>Gateway: 访问 n8n
    Gateway->>Gateway: 验证用户身份
    Gateway->>N8N: 转发请求 + X-Gateway-User-Id Header
    N8N->>N8N: 检查 JWT Cookie
    alt 未登录
        N8N->>DB: 查找用户 (by gatewayUserId)
        alt 用户不存在
            N8N->>DB: 创建新用户
            DB-->>N8N: 返回新用户
        else 用户已存在
            DB-->>N8N: 返回现有用户
        end
        N8N->>N8N: 签发 JWT Cookie
    end
    N8N-->>User: 返回响应 (已登录状态)
```

## 实现步骤

### 1. 中间件文件已创建

文件位置：`/packages/cli/src/middlewares/gateway-auto-auth.middleware.ts`

**核心功能**：
- ✅ 从 header 读取网关用户 ID (`X-Gateway-User-Id`)
- ✅ 自动查找或创建用户
- ✅ 使用固定密码创建账号
- ✅ 自动签发 JWT Cookie 完成登录
- ✅ 将用户信息附加到请求对象

### 2. 集成中间件到 Express 应用

需要修改 `/packages/cli/src/server.ts`，在认证中间件之前添加网关自动认证中间件。

#### 方案 A：全局中间件（推荐）

在 `server.ts` 的 `configureMiddlewares` 方法中添加：

```typescript
// 在 packages/cli/src/server.ts 中

import { createGatewayAutoAuthMiddleware } from '@/middlewares/gateway-auto-auth.middleware';

// 在 configureMiddlewares 方法中，cookieParser 之后添加
async configureMiddlewares() {
    // ... 现有代码 ...
    
    this.app.use(cookieParser());
    
    // 添加网关自动认证中间件（在所有路由之前）
    this.app.use(createGatewayAutoAuthMiddleware());
    
    // ... 其他中间件 ...
}
```

**位置参考**：
- 在 `cookieParser()` 之后
- 在路由注册之前
- 在 `ControllerRegistry` 激活之前

#### 方案 B：特定路由中间件

如果只想对特定路由启用，可以在 `controller.registry.ts` 中修改：

```typescript
// 在 packages/cli/src/controller.registry.ts 的 activateController 方法中

import { createGatewayAutoAuthMiddleware } from '@/middlewares/gateway-auto-auth.middleware';

// 在路由处理器中添加
router[route.method](
    route.path,
    
    // 添加网关自动认证中间件
    createGatewayAutoAuthMiddleware(),
    
    ...(route.skipAuth
        ? []
        : ([
                this.authService.createAuthMiddleware({
                    allowSkipMFA: route.allowSkipMFA,
                    allowSkipPreviewAuth: route.allowSkipPreviewAuth,
                }),
                // ... 其他中间件
            ] as RequestHandler[])),
    // ...
);
```

### 3. 配置环境变量（可选）

建议将固定密码和配置项移到环境变量：

在 `/packages/@n8n/config/src/configs/gateway-auth.config.ts` 创建配置：

```typescript
import { Config, Env } from '../decorators';

@Config
export class GatewayAuthConfig {
    /** 是否启用网关自动认证 */
    @Env('N8N_GATEWAY_AUTO_AUTH_ENABLED')
    enabled: boolean = false;

    /** 网关用户 ID Header 名称 */
    @Env('N8N_GATEWAY_USER_ID_HEADER')
    userIdHeader: string = 'x-gateway-user-id';

    /** 固定密码 */
    @Env('N8N_GATEWAY_FIXED_PASSWORD')
    fixedPassword: string = 'gateway-auto-auth-password-2024';

    /** 默认邮箱后缀 */
    @Env('N8N_GATEWAY_EMAIL_SUFFIX')
    emailSuffix: string = '@gateway.local';
}
```

然后在中间件中使用：

```typescript
import { GlobalConfig } from '@n8n/config';

const globalConfig = Container.get(GlobalConfig);
const gatewayConfig = globalConfig.gatewayAuth;

if (!gatewayConfig.enabled) {
    return next(); // 未启用时跳过
}

const gatewayUserId = req.headers[gatewayConfig.userIdHeader.toLowerCase()];
// ...
```

### 4. 修改用户查找逻辑（可选优化）

当前方案使用 `settings` JSON 字段存储 `gatewayUserId`。如果需要更好的性能，可以：

#### 选项 A：添加专用字段

在 User 实体中添加 `gatewayUserId` 字段：

```typescript
// 在 packages/@n8n/db/src/entities/user.ts

@Column({ type: 'varchar', length: 255, nullable: true })
gatewayUserId?: string;

@Index('IDX_user_gateway_id')
@Column({ type: 'varchar', length: 255, nullable: true })
gatewayUserId?: string;
```

然后创建数据库迁移。

#### 选项 B：使用 AuthIdentity 表

利用现有的 `AuthIdentity` 表存储网关认证信息：

```typescript
// 在中间件中
const authIdentity = await Container.get(AuthIdentityRepository).findOne({
    relations: { user: { role: true } },
    where: {
        providerId: gatewayUserId,
        providerType: 'gateway',
    },
});

if (authIdentity?.user) {
    return authIdentity.user;
}

// 创建用户时
const { user: newUser } = await userRepository.createUserWithProject({
    email,
    password: FIXED_PASSWORD,
    firstName: 'Gateway',
    lastName: `User ${gatewayUserId}`,
    role: GLOBAL_MEMBER_ROLE,
});

// 创建 AuthIdentity 关联
await Container.get(AuthIdentityRepository).save({
    providerId: gatewayUserId,
    providerType: 'gateway',
    user: newUser,
});
```

## 网关配置要求

### Nginx 示例

```nginx
location / {
    # 将认证后的用户 ID 写入 header
    proxy_set_header X-Gateway-User-Id $remote_user;
    
    # 或从认证系统获取
    # proxy_set_header X-Gateway-User-Id $auth_user_id;
    
    proxy_pass http://n8n-backend:5678;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Kong API Gateway 示例

```yaml
plugins:
  - name: request-transformer
    config:
      add:
        headers:
          - X-Gateway-User-Id:$(consumer.username)
```

### Traefik 示例

```yaml
http:
  middlewares:
    add-user-id:
      headers:
        customRequestHeaders:
          X-Gateway-User-Id: "{{ .User.Username }}"
```

## 安全考虑

### 1. Header 验证

**重要**：必须确保 `X-Gateway-User-Id` header 只能由网关设置，不能被客户端伪造。

在网关层配置：

```nginx
# Nginx - 移除客户端可能伪造的 header
proxy_set_header X-Gateway-User-Id "";
# 然后设置真实的用户 ID
proxy_set_header X-Gateway-User-Id $authenticated_user_id;
```

### 2. 网络隔离

确保 n8n 只能通过网关访问，不能直接暴露：

```yaml
# docker-compose.yml
services:
  n8n:
    networks:
      - internal
    # 不要暴露端口到外部
    # ports:
    #   - "5678:5678"
  
  gateway:
    networks:
      - internal
      - external
    ports:
      - "80:80"
      - "443:443"
```

### 3. IP 白名单（可选）

在中间件中添加 IP 验证：

```typescript
const GATEWAY_IPS = ['10.0.0.1', '10.0.0.2']; // 网关 IP

if (!GATEWAY_IPS.includes(req.ip)) {
    logger.warn(`Gateway auto-auth attempted from unauthorized IP: ${req.ip}`);
    return next();
}
```

### 4. 固定密码管理

- ✅ 使用强密码（至少 32 位随机字符）
- ✅ 存储在环境变量或密钥管理系统
- ✅ 定期轮换
- ✅ 不要在代码中硬编码

```bash
# 生成强密码
openssl rand -base64 32
```

## 测试方案

### 1. 单元测试

创建 `/packages/cli/src/middlewares/__tests__/gateway-auto-auth.middleware.test.ts`：

```typescript
import { createGatewayAutoAuthMiddleware } from '../gateway-auto-auth.middleware';
import type { AuthenticatedRequest } from '@n8n/db';
import type { Response, NextFunction } from 'express';

describe('GatewayAutoAuthMiddleware', () => {
    it('should create user on first access', async () => {
        const middleware = createGatewayAutoAuthMiddleware();
        const req = {
            headers: { 'x-gateway-user-id': 'test-user-123' },
        } as AuthenticatedRequest;
        const res = {} as Response;
        const next = jest.fn() as NextFunction;

        await middleware(req, res, next);

        expect(req.user).toBeDefined();
        expect(req.user?.email).toBe('test-user-123@gateway.local');
        expect(next).toHaveBeenCalled();
    });

    it('should skip when user already authenticated', async () => {
        const middleware = createGatewayAutoAuthMiddleware();
        const req = {
            user: { id: 'existing-user' },
            headers: { 'x-gateway-user-id': 'test-user-123' },
        } as AuthenticatedRequest;
        const res = {} as Response;
        const next = jest.fn() as NextFunction;

        await middleware(req, res, next);

        expect(req.user.id).toBe('existing-user');
        expect(next).toHaveBeenCalled();
    });
});
```

### 2. 手动测试

使用 curl 模拟网关请求：

```bash
# 测试自动注册
curl -v http://localhost:5678/ \
  -H "X-Gateway-User-Id: test-user-001" \
  -c cookies.txt

# 检查是否设置了 Cookie
cat cookies.txt

# 测试自动登录（使用已创建的用户）
curl -v http://localhost:5678/rest/login \
  -H "X-Gateway-User-Id: test-user-001" \
  -b cookies.txt
```

### 3. 集成测试

在数据库中验证用户创建：

```sql
-- 查看网关创建的用户
SELECT id, email, firstName, lastName, settings 
FROM user 
WHERE email LIKE '%@gateway.local';

-- 查看用户的 settings 字段
SELECT settings->>'gatewayUserId' as gateway_id, email 
FROM user 
WHERE settings->>'gatewayUserId' IS NOT NULL;
```

## 故障排查

### 问题 1：用户未自动登录

**检查项**：
1. Header 是否正确传递：`console.log(req.headers['x-gateway-user-id'])`
2. 中间件是否正确注册：检查 `server.ts` 中的顺序
3. 查看日志：`N8N_LOG_LEVEL=debug pnpm start`

### 问题 2：重复创建用户

**原因**：邮箱冲突或 gatewayUserId 查询失败

**解决**：
- 检查数据库中 settings 字段的 JSON 格式
- 考虑使用 AuthIdentity 表方案

### 问题 3：Cookie 未设置

**检查项**：
1. `authService.issueCookie()` 是否被调用
2. 响应头中是否有 `Set-Cookie`
3. 域名和路径配置是否正确

## 回滚方案

如果需要禁用网关自动认证：

### 方法 1：环境变量控制

```bash
N8N_GATEWAY_AUTO_AUTH_ENABLED=false
```

### 方法 2：注释中间件

在 `server.ts` 中注释掉：

```typescript
// this.app.use(createGatewayAutoAuthMiddleware());
```

### 方法 3：删除文件

```bash
rm packages/cli/src/middlewares/gateway-auto-auth.middleware.ts
```

## 后续优化建议

1. **性能优化**
   - 添加用户缓存（Redis）
   - 使用数据库索引优化查询

2. **功能增强**
   - 支持用户信息同步（姓名、邮箱等）
   - 支持用户角色映射（从网关获取角色）
   - 支持用户注销时清理

3. **监控告警**
   - 记录自动注册事件
   - 监控异常登录行为
   - 统计网关用户数量

4. **文档完善**
   - 添加 API 文档
   - 更新用户手册
   - 提供配置模板

## 相关文件

- 中间件实现：`/packages/cli/src/middlewares/gateway-auto-auth.middleware.ts`
- 认证服务：`/packages/cli/src/auth/auth.service.ts`
- 用户仓库：`/packages/@n8n/db/src/repositories/user.repository.ts`
- 服务器配置：`/packages/cli/src/server.ts`
- 控制器注册：`/packages/cli/src/controller.registry.ts`

## 参考资料

- n8n 认证架构：`/TECH_ARCHITECTURE.md` - 安全特性章节
- LDAP 集成示例：`/packages/cli/src/ldap.ee/helpers.ee.ts`
- SAML 集成示例：`/packages/cli/src/sso.ee/saml/saml.service.ee.ts`
- Express 中间件文档：https://expressjs.com/en/guide/using-middleware.html
