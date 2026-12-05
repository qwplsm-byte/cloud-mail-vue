//流式读取并解码为 UTF-8 文本
//必须复用同一个 TextDecoder 并开启 stream, 否则跨分块的多字节字符会被截断成乱码
export async function readStreamText(stream) {

	const decoder = new TextDecoder();
	const reader = stream.getReader();

	let text = '';

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		text += decoder.decode(value, { stream: true });
	}

	//flush 解码器内部可能残留的半个字符
	return text + decoder.decode();
}

export default { readStreamText };
