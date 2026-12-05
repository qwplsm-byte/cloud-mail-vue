import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/service/setting-service', () => ({
	default: { query: vi.fn() }
}));

vi.mock('../src/service/s3-service', () => ({
	default: { getObj: vi.fn(), putObj: vi.fn(), deleteObj: vi.fn() }
}));

vi.mock('../src/service/kv-obj-service', () => ({
	default: { getObj: vi.fn(), putObj: vi.fn(), deleteObj: vi.fn() }
}));

import settingService from '../src/service/setting-service';
import s3Service from '../src/service/s3-service';
import kvObjService from '../src/service/kv-obj-service';
import r2Service from '../src/service/r2-service';

describe('r2Service.toObjResp 按存储类型读取', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('S3 存储必须从 S3 读取对象', async () => {
		settingService.query.mockResolvedValue({ storageType: 's3' });
		const response = new Response('s3-content');
		s3Service.getObj.mockResolvedValue(response);

		const result = await r2Service.toObjResp({ env: {} }, 'attachments/a.png');

		expect(s3Service.getObj).toHaveBeenCalledWith(expect.anything(), 'attachments/a.png');
		expect(kvObjService.getObj).not.toHaveBeenCalled();
		expect(result).toBe(response);
	});

	it('S3 读取失败时回退 KV, 兼容切换存储前的历史数据', async () => {
		settingService.query.mockResolvedValue({ storageType: 's3' });
		s3Service.getObj.mockRejectedValue(new Error('NoSuchKey'));
		kvObjService.getObj.mockResolvedValue(null);

		const result = await r2Service.toObjResp({ env: {} }, 'attachments/legacy.png');

		expect(kvObjService.getObj).toHaveBeenCalledWith(expect.anything(), 'attachments/legacy.png');
		expect(result).toBeNull();
	});

	it('KV 存储仍从 KV 读取', async () => {
		settingService.query.mockResolvedValue({ storageType: 'kv' });
		kvObjService.getObj.mockResolvedValue(new Response('kv'));

		await r2Service.toObjResp({ env: {} }, 'attachments/b.png');

		expect(kvObjService.getObj).toHaveBeenCalledWith(expect.anything(), 'attachments/b.png');
		expect(s3Service.getObj).not.toHaveBeenCalled();
	});
});
