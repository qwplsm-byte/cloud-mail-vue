import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
	query: vi.fn(),
	receive: vi.fn(),
	completeReceive: vi.fn(),
	updateCategory: vi.fn(),
	selectByEmail: vi.fn(),
	selectUser: vi.fn(),
	selectRole: vi.fn(),
	hasAvailDomainPerm: vi.fn(),
	isBanEmail: vi.fn(),
	extractMeta: vi.fn(),
	classifyEmail: vi.fn(),
	autoReplyMail: vi.fn(),
	sendEmailToBot: vi.fn(),
	sendWebhook: vi.fn(),
	addAtt: vi.fn()
}));

vi.mock('../../src/service/setting-service', () => ({
	default: { query: mocks.query }
}));

vi.mock('../../src/service/email-service', () => ({
	default: {
		receive: mocks.receive,
		completeReceive: mocks.completeReceive,
		updateCategory: mocks.updateCategory
	}
}));

vi.mock('../../src/service/account-service', () => ({
	default: { selectByEmailIncludeDel: mocks.selectByEmail }
}));

vi.mock('../../src/service/user-service', () => ({
	default: { selectByIdIncludeDel: mocks.selectUser }
}));

vi.mock('../../src/service/role-service', () => ({
	default: {
		selectByUserId: mocks.selectRole,
		hasAvailDomainPerm: mocks.hasAvailDomainPerm,
		isBanEmail: mocks.isBanEmail
	}
}));

vi.mock('../../src/service/ai-service', () => ({
	default: { extractMeta: mocks.extractMeta, classifyEmail: mocks.classifyEmail }
}));

vi.mock('../../src/service/ai-agent-service', () => ({
	default: { autoReplyMail: mocks.autoReplyMail }
}));

vi.mock('../../src/service/telegram-service', () => ({
	default: { sendEmailToBot: mocks.sendEmailToBot }
}));

vi.mock('../../src/service/webhook-service', () => ({
	default: { sendEmail: mocks.sendWebhook }
}));

vi.mock('../../src/service/att-service', () => ({
	default: { addAtt: mocks.addAtt }
}));

import { email } from '../../src/email/email';

function defaultSetting(overrides = {}) {
	return {
		receive: 0,
		tgChatId: '',
		tgBotStatus: 1,
		forwardStatus: 1,
		forwardEmail: '',
		webhookStatus: 1,
		webhookUrl: '',
		webhookRetry: 0,
		webhookSecret: '',
		ruleEmail: '',
		ruleType: 0,
		r2Domain: '',
		noRecipient: 0,
		blackSubject: '',
		blackContent: '',
		blackFrom: '',
		aiCode: 0,
		aiCodeFilter: '',
		aiCategory: 0,
		aiBaseUrl: '',
		aiApiKey: '',
		aiModel: '',
		aiMailStatus: 0,
		...overrides
	};
}

function prepare(overrides) {
	mocks.query.mockResolvedValue(defaultSetting(overrides));
	mocks.selectByEmail.mockResolvedValue({ accountId: 3, userId: 2, email: 'user@example.com' });
	mocks.selectUser.mockResolvedValue({ userId: 2, email: 'user@example.com' });
	mocks.selectRole.mockResolvedValue({ banEmail: '', availDomain: '' });
	mocks.hasAvailDomainPerm.mockReturnValue(true);
	mocks.isBanEmail.mockReturnValue(false);
	mocks.extractMeta.mockResolvedValue({ code: '', amount: '', period: '' });
	mocks.classifyEmail.mockResolvedValue(null);
	mocks.receive.mockResolvedValue({ emailId: 1, userId: 2, accountId: 3 });
	mocks.completeReceive.mockResolvedValue({ emailId: 1, userId: 2, accountId: 3 });
}

function buildMessage(raw) {
	return {
		raw: new Response(raw).body,
		to: 'user@example.com',
		headers: new Headers(),
		setReject: vi.fn()
	};
}

const rawWithoutFrom = [
	'Subject: no sender',
	'To: user@example.com',
	'Content-Type: text/plain; charset=utf-8',
	'',
	'hello'
].join('\r\n');

const ctx = { waitUntil: () => {} };

describe('入站邮件缺少 From 头', () => {

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('不抛异常并照常入库', async () => {
		prepare();
		const message = buildMessage(rawWithoutFrom);
		const pending = [];
		const waiting = { waitUntil: promise => pending.push(promise) };

		await email(message, { admin: 'admin@example.com' }, waiting);
		await Promise.all(pending);

		expect(message.setReject).not.toHaveBeenCalled();
		expect(mocks.receive).toHaveBeenCalledTimes(1);

		const params = mocks.receive.mock.calls[0][1];
		expect(params.sendEmail).toBe('');
		expect(params.name).toBe('');
	});

	it('开启 AI 自动回复时也不会拿空发件人地址去回信', async () => {
		prepare({ aiMailStatus: 1 });
		const message = buildMessage(rawWithoutFrom);

		await email(message, { admin: 'admin@example.com' }, ctx);

		expect(mocks.receive).toHaveBeenCalledTimes(1);
		expect(mocks.autoReplyMail).not.toHaveBeenCalled();
	});
});
