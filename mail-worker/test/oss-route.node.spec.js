import { describe, it, expect, vi, beforeEach } from 'vitest';

const { toObjResp } = vi.hoisted(() => ({ toObjResp: vi.fn() }));

vi.mock('../src/service/r2-service', () => ({
	default: { toObjResp }
}));

import worker from '../src/index.js';

describe('/oss direct object link', () => {
	beforeEach(() => {
		toObjResp.mockReset();
	});

	it('serves /oss/<key> from object storage instead of the SPA fallback', async () => {
		toObjResp.mockResolvedValue(new Response('audio-bytes', {
			status: 200,
			headers: { 'Content-Type': 'audio/mpeg' }
		}));
		const assetsFetch = vi.fn(async () => new Response('<html></html>', {
			status: 200,
			headers: { 'Content-Type': 'text/html' }
		}));

		const res = await worker.fetch(
			new Request('https://example.com/oss/voice/1/a.mp3'),
			{ assets: { fetch: assetsFetch } },
			{}
		);

		expect(toObjResp).toHaveBeenCalledWith({ env: expect.anything(), req: expect.anything() }, 'voice/1/a.mp3');
		expect(assetsFetch).not.toHaveBeenCalled();
		expect(res.headers.get('content-type')).toBe('audio/mpeg');
		expect(await res.text()).toBe('audio-bytes');
	});

	it('returns 404 for a missing object', async () => {
		toObjResp.mockResolvedValue(null);

		const res = await worker.fetch(
			new Request('https://example.com/oss/voice/1/missing.mp3'),
			{ assets: { fetch: vi.fn() } },
			{}
		);

		expect(res.status).toBe(404);
	});
});
