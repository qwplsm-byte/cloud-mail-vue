import app from './hono/webs';
import { email } from './email/email';
import userService from './service/user-service';
import verifyRecordService from './service/verify-record-service';
import emailService from './service/email-service';
import r2Service from './service/r2-service';
import oauthService from './service/oauth-service';
import analysisService from './service/analysis-service';
export default {
	 async fetch(req, env, ctx) {

		const url = new URL(req.url)

		if (url.pathname.startsWith('/api/')) {
			url.pathname = url.pathname.replace('/api', '')
			req = new Request(url.toString(), req)
			return app.fetch(req, env, ctx);
		}

		 if (['/static/','/attachments/'].some(p => url.pathname.startsWith(p))) {
			 return await r2Service.toObjResp({ env, req }, url.pathname.substring(1));
		 }

		//对象存储直链: /oss/<key>(AI 语音等), 必须在这里直接流式返回
		//否则会落到下面的静态资源回退, <audio> 拿到的是 index.html, 播放与时长全部失效
		if (url.pathname.startsWith('/oss/')) {
			const obj = await r2Service.toObjResp({ env, req }, url.pathname.substring('/oss/'.length));
			return obj || new Response('Not Found', { status: 404 });
		}

		return env.assets.fetch(req);
	},
	email: email,
	async scheduled(c, env, ctx) {
		//wrangler.toml 只配置了 "0 * * * *", 原 */30 分支永远不会命中, 已移除
		await verifyRecordService.clearRecord({ env })
		await userService.resetDaySendCount({ env })
		await emailService.completeReceiveAll({ env })
		await emailService.autoClean({ env })
		await analysisService.refreshEchartsCache({ env })
		await oauthService.clearNoBindOathUser({ env })
	},
};