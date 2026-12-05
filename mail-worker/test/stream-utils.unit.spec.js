import { describe, it, expect } from 'vitest';
import { readStreamText } from '../src/utils/stream-utils';

function streamOf(chunks) {
	return new ReadableStream({
		start(controller) {
			for (const chunk of chunks) {
				controller.enqueue(chunk);
			}
			controller.close();
		}
	});
}

describe('readStreamText', () => {
	it('跨分块的多字节字符不会被截断成乱码', async () => {
		const text = '你好，世界🙂 cloud mail';
		const bytes = new TextEncoder().encode(text);
		//在第一个汉字的 3 个字节中间切分, 模拟流式读取的分块边界
		const chunks = [bytes.subarray(0, 1), bytes.subarray(1, 5), bytes.subarray(5)];

		const result = await readStreamText(streamOf(chunks));

		expect(result).toBe(text);
		expect(result).not.toContain('\uFFFD');
	});

	it('ASCII 内容分多块读取结果不变', async () => {
		const text = 'hello world';
		const bytes = new TextEncoder().encode(text);
		const chunks = [bytes.subarray(0, 4), bytes.subarray(4, 7), bytes.subarray(7)];

		await expect(readStreamText(streamOf(chunks))).resolves.toBe(text);
	});
});
