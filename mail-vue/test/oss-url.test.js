import test from 'node:test'
import assert from 'node:assert/strict'
import {buildOssUrl} from '../src/utils/oss-url.js'

//语音播放/下载地址必须带 API 基础路径, 否则 /oss/ 会被静态资源兜底, 音频无法播放
test('buildOssUrl prefixes api base', () => {
  assert.equal(buildOssUrl('/api', 'voice/1/a.mp3'), '/api/oss/voice/1/a.mp3')
})

test('buildOssUrl handles absolute base with trailing slash', () => {
  assert.equal(
    buildOssUrl('http://127.0.0.1:8787/api/', 'voice/1/a.mp3'),
    'http://127.0.0.1:8787/api/oss/voice/1/a.mp3'
  )
})

test('buildOssUrl returns empty string without key', () => {
  assert.equal(buildOssUrl('/api', ''), '')
  assert.equal(buildOssUrl('/api', undefined), '')
})
