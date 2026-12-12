import { describe, it, expect } from 'vitest';
import emailService from '../src/service/email-service';

describe('Brevo 正文内嵌图片', () => {

	it('站内图片改用对象存储外链, 不再把二进制拼成 data URI', async () => {
		const html = '<p><img src="cid:abc"></p>';
		const images = [{
			contentId: 'abc',
			key: 'attachments/1a2b.png',
			mimeType: 'image/png',
			content: new Uint8Array([137, 80, 78, 71]).buffer
		}];

		const result = await emailService.toBrevoHtml(html, images, 'oss.example.com');

		expect(result).toContain('https://oss.example.com/attachments/1a2b.png');
		expect(result).not.toContain('[object ArrayBuffer]');
	});

	it('没有外链域名时把二进制转成 base64, 不留 [object ArrayBuffer]', async () => {
		const html = '<img src="cid:abc">';
		const images = [{
			contentId: 'abc',
			mimeType: 'image/png',
			content: new Uint8Array([137, 80, 78, 71]).buffer
		}];

		const result = await emailService.toBrevoHtml(html, images, '');

		expect(result).toContain('data:image/png;base64,');
		expect(result).not.toContain('[object ArrayBuffer]');
	});

	it('编辑器里的 base64 图片仍转成 data URI', async () => {
		const result = await emailService.toBrevoHtml(
			'<img src="cid:c1">',
			[{ contentId: 'c1', mimeType: 'image/gif', content: 'R0lGODlh' }],
			'oss.example.com'
		);

		expect(result).toContain('data:image/gif;base64,R0lGODlh');
	});
});
