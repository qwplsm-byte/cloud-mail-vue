import test from 'node:test'
import assert from 'node:assert/strict'
import { isRunnableMessage, mergeRestored } from '../src/utils/ai-chat-state.js'

//与页面里的 fromSaved 保持同构, 只保留测试关心的字段
function fromSaved(m) {
  return {
    id: m.id,
    role: m.role || 'assistant',
    content: m.content || '',
    actions: (m.plan && m.plan.actions) || [],
    results: m.results || [],
    status: m.status || 'done'
  }
}

test('同一 id 以镜像版本为准, 已落库的旧状态不能覆盖刚执行完的结果', () => {
  const rows = [fromSaved({ id: 'm1', status: 'pending', plan: { actions: [{ type: 'deleteEmails' }] } })]
  const mirror = [{ id: 'm1', status: 'done', results: [{ success: true }] }]

  const restored = mergeRestored(rows, mirror, fromSaved)

  assert.equal(restored.length, 1)
  assert.equal(restored[0].status, 'done')
  assert.deepEqual(restored[0].results, [{ success: true }])
  assert.equal(isRunnableMessage(restored[0]), false)
})

test('镜像里尚未同步的尾部消息补在最后', () => {
  const rows = [fromSaved({ id: 'm1' }), fromSaved({ id: 'm2' })]
  const mirror = [
    { id: 'm1' },
    { id: 'm2' },
    { id: 'm3', status: 'pending', plan: { actions: [{ type: 'sendMail' }] } }
  ]

  const restored = mergeRestored(rows, mirror, fromSaved)

  assert.deepEqual(restored.map(m => m.id), ['m1', 'm2', 'm3'])
  assert.equal(restored[2].status, 'pending')
})

test('不会把已被服务端裁剪的旧消息接到最新记录后面', () => {
  const rows = [fromSaved({ id: 'm2' }), fromSaved({ id: 'm3' }), fromSaved({ id: 'm4' })]
  const mirror = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }, { id: 'm4' }]

  const restored = mergeRestored(rows, mirror, fromSaved)

  assert.deepEqual(restored.map(m => m.id), ['m2', 'm3', 'm4'])
})

test('服务端还没有记录时完整恢复镜像', () => {
  const mirror = [{ id: 'm1' }, { id: 'm2', status: 'pending', plan: { actions: [{ type: 'addEmails' }] } }]

  const restored = mergeRestored([], mirror, fromSaved)

  assert.deepEqual(restored.map(m => m.id), ['m1', 'm2'])
})

test('与服务端没有交集时保留镜像里尚未同步的消息', () => {
  const rows = [fromSaved({ id: 's1' })]
  const mirror = [{ id: 'm1' }, { id: 'm2' }]

  const restored = mergeRestored(rows, mirror, fromSaved)

  assert.deepEqual(restored.map(m => m.id), ['s1', 'm1', 'm2'])
})

test('没有镜像时直接使用服务端记录', () => {
  const rows = [fromSaved({ id: 'm1' })]

  assert.deepEqual(mergeRestored(rows, [], fromSaved), rows)
})

test('只有待执行且未执行的消息才能触发执行', () => {
  assert.equal(isRunnableMessage({ status: 'pending' }), true)
  assert.equal(isRunnableMessage({ status: 'done' }), false)
  assert.equal(isRunnableMessage({ status: 'pending', executed: true }), false)
  assert.equal(isRunnableMessage({ status: 'pending', executing: true }), false)
  assert.equal(isRunnableMessage({}), false)
  assert.equal(isRunnableMessage(null), false)
})
