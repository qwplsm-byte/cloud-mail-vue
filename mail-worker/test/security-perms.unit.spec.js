import { describe, it, expect } from 'vitest';
import { requirePerms, premKey, permKeyToPaths } from '../src/security/security';

describe('全局布局背景接口的权限校验', () => {
	const routes = ['/setting/setLayoutBackground', '/setting/deleteLayoutBackground'];

	it('必须进入权限拦截列表', () => {
		for (const route of routes) {
			expect(requirePerms).toContain(route);
		}
	});

	it('拥有 setting:set 权限才映射到这些接口', () => {
		const paths = permKeyToPaths(['setting:set']);
		for (const route of routes) {
			expect(paths).toContain(route);
		}
		expect(premKey['setting:set']).toEqual(expect.arrayContaining(routes));
	});

	it('普通用户的其它权限不会映射到全局布局背景接口', () => {
		const paths = permKeyToPaths(['email:send', 'account:delete']);
		for (const route of routes) {
			expect(paths).not.toContain(route);
		}
	});
});
