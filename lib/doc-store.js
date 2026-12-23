const blank = { title: 'Untitled document', html: '' };
const cleanRoom = value => String(value || 'welcome').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'welcome';
function config() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Persistent storage is not configured. Add KV_REST_API_URL and KV_REST_API_TOKEN in Vercel.');
  return { url: url.replace(/\/$/, ''), token };
}
async function command(parts) {
  const { url, token } = config();
  const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(parts) });
  if (!response.ok) throw new Error(`Storage request failed (${response.status})`);
  return (await response.json()).result;
}
async function load(room) {
  const value = await command(['GET', `doc:${cleanRoom(room)}`]);
  if (!value) return { ...blank };
  try { return JSON.parse(value); } catch { return { ...blank }; }
}
async function save(room, doc) {
  const value = { title: String(doc.title || blank.title).slice(0, 200), html: String(doc.html || '').slice(0, 2000000) };
  await command(['SET', `doc:${cleanRoom(room)}`, JSON.stringify(value)]);
  return value;
}
module.exports = { load, save, cleanRoom, blank };
