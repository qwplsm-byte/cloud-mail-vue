//Fish Audio TTS: 把一段文字合成为 mp3。
//key 只放服务端环境变量, 前端永远接触不到; 音色ID由用户在 AI 助手里填写后随请求带上。
const TTS_URL = 'https://api.fish.audio/v1/tts';
//一次语音最长文本量, 太长又慢又贵, 也超出"语音消息"的合理长度
const TEXT_MAX = 200;

const fishTtsService = {

	//是否具备生成语音的条件: 有 key 且有音色
	ready(c, voiceId) {
		return !!(c.env.FISH_API_KEY && (String(voiceId || '').trim() || c.env.FISH_VOICE_ID));
	},

	//返回音频 ArrayBuffer; 失败抛错, 由调用方决定降级方式
	async speak(c, text, voiceId) {
		const content = String(text || '')
			.replace(/[*_`#>]/g, '')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, TEXT_MAX);

		if (!content) {
			throw new Error('语音内容为空');
		}

		if (!c.env.FISH_API_KEY) {
			throw new Error('未配置 Fish Audio API Key');
		}

		//请求里带的音色优先, 其次是服务器默认音色
		const referenceId = String(voiceId || c.env.FISH_VOICE_ID || '').trim();

		if (!referenceId) {
			throw new Error('未配置语音音色ID');
		}

		const resp = await fetch(TTS_URL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${c.env.FISH_API_KEY}`,
				'Content-Type': 'application/json',
				//模型名放请求头, 默认用免费的 s2.1-pro-free
				model: c.env.FISH_TTS_MODEL || 's2.1-pro-free'
			},
			body: JSON.stringify({
				text: content,
				reference_id: referenceId,
				format: 'mp3',
				mp3_bitrate: 128,
				latency: 'normal',
				normalize: true
			})
		});

		if (!resp.ok) {
			let message = '';

			try {
				const data = await resp.json();
				message = data?.message || data?.status || '';
			} catch (e) {
				//错误响应不是 JSON 时忽略
			}

			throw new Error(`语音合成失败(${resp.status})${message ? ': ' + message : ''}`);
		}

		return await resp.arrayBuffer();
	}
};

export default fishTtsService;
