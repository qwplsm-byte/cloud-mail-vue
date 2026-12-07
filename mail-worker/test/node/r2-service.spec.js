import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
	query: vi.fn(),
	kvGetObj: vi.fn(),
	s3GetObj: vi.fn()
}));

vi.mock('../../src/service/setting-service', () => ({
	default: { query: mocks.query }
}));

vi.mock('../../src/service/kv-obj-service', () => ({
	default: { getObj: mocks.kvGetObj }
}));

vi.mock('../../src/service/s3-service', () => ({
	default: { getObj: mocks.s3GetObj }
}));

import r2Service from '../../src/service/r2-service';

function context() {
	return {
		env: {},
		req: new Request('https://mail.example.com/static/a.png')
	};
}

describe('r2Service.toObjResp', () => {

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('S3 存储时从 S3 读取, 不能回落到 KV', async () => {
		mocks.query.mockResolvedValue({ storageType: 's3' });
		const response = new Response('image');
		mocks.s3GetObj.mockResolvedValue(response);

		const result = await r2Service.toObjResp(context(), 'attachments/1.png');

		expect(result).toBe(response);
		expect(mocks.s3GetObj).toHaveBeenCalledWith(expect.anything(), 'attachments/1.png');
		expect(mocks.kvGetObj).not.toHaveBeenCalled();
	});

	it('S3 对象不存在时返回 null', async () => {
		mocks.query.mockResolvedValue({ storageType: 's3' });
		const missing = Object.assign(new Error('missing'), { name: 'NoSuchKey' });
		mocks.s3GetObj.mockRejectedValue(missing);

		await expect(r2Service.toObjResp(context(), 'attachments/1.png')).resolves.toBeNull();
		expect(mocks.kvGetObj).not.toHaveBeenCalled();
	});

	it('KV 存储时仍然走 KV', async () => {
		mocks.query.mockResolvedValue({ storageType: 'kv' });
		const response = new Response('kv');
		mocks.kvGetObj.mockResolvedValue(response);

		await expect(r2Service.toObjResp(context(), 'attachments/1.png')).resolves.toBe(response);
		expect(mocks.s3GetObj).not.toHaveBeenCalled();
	});
});
