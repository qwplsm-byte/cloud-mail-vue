//对象存储 key 转访问地址。
//必须带上 API 基础路径(如 /api): 后端 /oss/* 路由挂在 Hono 应用下, 只对 /api/* 生效;
//直接拼 /oss/ 会被静态资源的 SPA 回退命中, <audio> 拿到的是 index.html, 无法播放。
export function buildOssUrl(base, key) {
  if (!key) {
    return ''
  }

  const prefix = String(base || '').replace(/\/+$/, '')
  return `${prefix}/oss/${key}`
}
