const { load, save } = require('../lib/doc-store');
module.exports = async function handler(req, res) {
  const room = req.query?.room || new URL(req.url, 'https://local.invalid').searchParams.get('room');
  try {
    if (req.method === 'GET') { res.setHeader('Cache-Control', 'no-store'); return res.status(200).json(await load(room)); }
    if (req.method === 'POST') { const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); return res.status(200).json({ ok: true, state: await save(room, body) }); }
    res.setHeader('Allow', 'GET, POST'); return res.status(405).send('Method not allowed');
  } catch (error) { console.error(error); return res.status(503).json({ error: error.message }); }
};
