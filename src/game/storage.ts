import { readCheckpoint, type Checkpoint } from './expedition'
const id = 'northbound-lake-v1'
export const get = (key: string) => {
  try {
    return localStorage.getItem(id + key)
  } catch {
    return null
  }
}
export const set = (key: string, value: string) => {
  try {
    localStorage.setItem(id + key, value)
    return true
  } catch {
    return false
  }
}
const database = new Promise<IDBDatabase | null>((resolve) => {
  try {
    const request = indexedDB.open(id, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('expedition')
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => resolve(null)
    setTimeout(() => resolve(null), 1800)
  } catch {
    resolve(null)
  }
})
async function access(write?: Checkpoint): Promise<unknown> {
  const db = await database
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('expedition', write ? 'readwrite' : 'readonly')
      const store = tx.objectStore('expedition')
      const req = write ? store.put(write, 'lake') : store.get('lake')
      tx.oncomplete = () => resolve(write ? true : req.result)
      tx.onabort = tx.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}
export async function restore() {
  const data = readCheckpoint(await access())
  if (data) return data
  try {
    return readCheckpoint(JSON.parse(get('save') ?? 'null'))
  } catch {}
  return null
}
export async function persist(s: Checkpoint) {
  const stored = set('save', JSON.stringify(s))
  return (await access(s)) === true || stored
}
