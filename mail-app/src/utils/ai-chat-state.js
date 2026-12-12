//服务端记录与本地镜像合并:
//1. 同一 id 以镜像里的版本为准, 避免执行结果/状态等尚未落盘的更新被服务端旧记录覆盖
//2. 镜像独有的条目只补最后一条已同步记录之后的未同步尾部, 避免把已被服务端裁剪的旧消息又插到末尾
export function mergeRestored(rows, mirrorMessages, fromSaved) {
  const serverRows = Array.isArray(rows) ? rows : []
  const mirrorRows = Array.isArray(mirrorMessages) ? mirrorMessages : []

  if (!mirrorRows.length) {
    return serverRows
  }

  const pendingRows = mirrorRows.map(fromSaved)
  const pendingById = new Map(pendingRows.map(m => [m.id, m]))
  const seen = new Set()

  const merged = serverRows.map(row => {
    seen.add(row.id)
    return pendingById.get(row.id) || row
  })

  //找到镜像中最后一条已同步到服务端的记录, 只追加它之后的未同步尾部
  let tailStart = 0
  for (let i = pendingRows.length - 1; i >= 0; i--) {
    if (seen.has(pendingRows[i].id)) {
      tailStart = i + 1
      break
    }
  }

  return merged.concat(pendingRows.slice(tailStart).filter(m => !seen.has(m.id)))
}

//只有计划仍处于待执行状态的消息才能被执行。
//执行标记 executed 不会持久化, 重启后必须用落库的 status 兜底, 防止重复执行删除/发信等有副作用的操作。
export function isRunnableMessage(msg) {
  return !!msg && !msg.executing && !msg.executed && msg.status === 'pending'
}
