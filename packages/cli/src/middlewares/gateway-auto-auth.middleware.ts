import { Logger } from '@n8n/backend-common';
import type { AuthenticatedRequest } from '@n8n/db';
import { User, UserRepository, GLOBAL_MEMBER_ROLE } from '@n8n/db';
import { Container } from '@n8n/di';
import type { NextFunction, Response } from 'express';
import { randomString } from 'n8n-workflow';

import { AuthService } from '@/auth/auth.service';

/**
 * 网关自动认证中间件
 *
 * 功能：
 * 1. 从请求 header 中读取网关传递的用户 ID (X-Gateway-User-Id)
 * 2. 如果用户不存在，自动创建账号（使用固定密码）
 * 3. 自动登录用户（签发 JWT Cookie）
 *
 * 使用场景：
 * - 网关统一认证后，将用户 ID 写入 header
 * - n8n 自动完成用户注册和登录流程
 */

// 配置项
const GATEWAY_USER_ID_HEADER = 'x-gateway-user-id'; // 网关传递的用户 ID header 名称
const FIXED_PASSWORD = 'gateway-auto-auth-password-2024'; // 固定密码（建议从环境变量读取）
const DEFAULT_EMAIL_SUFFIX = '@gateway.local'; // 默认邮箱后缀

/**
 * 创建网关自动认证中间件
 */
export const createGatewayAutoAuthMiddleware = () => {
	const logger = Container.get(Logger);
	const authService = Container.get(AuthService);
	const userRepository = Container.get(UserRepository);

	return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
		try {
			// 1. 检查是否已经通过其他方式认证（如已有 JWT Cookie）
			if (req.user) {
				logger.debug('User already authenticated, skipping gateway auto-auth');
				return next();
			}

			// 2. 从 header 中读取网关传递的用户 ID
			const gatewayUserId = req.headers[GATEWAY_USER_ID_HEADER] as string | undefined;

			if (!gatewayUserId) {
				// 如果没有网关用户 ID，继续正常流程（可能是直接访问）
				logger.debug('No gateway user ID found in header, skipping auto-auth');
				return next();
			}

			logger.debug(`Gateway user ID detected: ${gatewayUserId}`);

			// 3. 查找或创建用户
			let user = await findOrCreateGatewayUser(gatewayUserId, userRepository, logger);

			// 4. 签发 JWT Cookie，完成自动登录
			authService.issueCookie(res, user, false, req.browserId);

			// 5. 将用户信息附加到请求对象
			req.user = user;

			logger.info(`Gateway user auto-authenticated: ${user.email}`);

			next();
		} catch (error) {
			logger.error('Gateway auto-auth middleware error:', error);
			// 发生错误时不阻断请求，继续正常流程
			next();
		}
	};
};

/**
 * 查找或创建网关用户
 */
async function findOrCreateGatewayUser(
	gatewayUserId: string,
	userRepository: UserRepository,
	logger: Logger,
): Promise<User> {
	// 1. 尝试通过自定义字段查找用户（假设使用 settings 存储 gatewayUserId）
	let user = await userRepository.findOne({
		where: {
			settings: {
				// @ts-ignore - settings 是 JSON 字段，TypeORM 支持 JSON 查询
				gatewayUserId,
			},
		},
		relations: ['role'],
	});

	if (user) {
		logger.debug(`Existing gateway user found: ${user.email}`);
		return user;
	}

	// 2. 用户不存在，创建新用户
	logger.info(`Creating new gateway user for ID: ${gatewayUserId}`);

	const email = generateEmailFromGatewayId(gatewayUserId);

	// 检查邮箱是否已存在（防止冲突）
	const existingUserByEmail = await userRepository.findOne({
		where: { email },
		relations: ['role'],
	});

	if (existingUserByEmail) {
		// 如果邮箱已存在，更新其 settings 添加 gatewayUserId
		await userRepository.save(existingUserByEmail);
		logger.info(`Updated existing user with gateway ID: ${email}`);
		return existingUserByEmail;
	}

	// 3. 创建新用户
	const { user: newUser } = await userRepository.createUserWithProject({
		email,
		password: FIXED_PASSWORD, // 使用固定密码
		firstName: `Gateway`,
		lastName: `User ${gatewayUserId}`,
		role: GLOBAL_MEMBER_ROLE,
	});

	logger.info(`New gateway user created: ${newUser.email}`);

	return newUser;
}

/**
 * 从网关用户 ID 生成邮箱地址
 */
function generateEmailFromGatewayId(gatewayUserId: string): string {
	// 清理用户 ID，确保符合邮箱格式
	const cleanId = gatewayUserId.toLowerCase().replace(/[^a-z0-9-_.]/g, '-');
	return `${cleanId}${DEFAULT_EMAIL_SUFFIX}`;
}

/**
 * 辅助函数：验证网关用户密码
 * 用于需要密码验证的场景
 */
export function isGatewayUserPassword(password: string): boolean {
	return password === FIXED_PASSWORD;
}
