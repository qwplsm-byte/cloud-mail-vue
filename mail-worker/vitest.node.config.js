import { defineConfig } from 'vitest/config';

//纯 Node 单测: 不依赖 wrangler 配置, 相关 Cloudflare 绑定由用例自行 mock
export default defineConfig({
	test: {
		environment: 'node',
		include: ['test/node/**/*.spec.js']
	}
});
