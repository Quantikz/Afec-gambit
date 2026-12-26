// Afec Gambit Telegram bot: answers /start and /play with an inline "Play" button that opens the Mini App.
// Dependency-free Node HTTP server on 127.0.0.1 (Caddy forwards POST /tg/webhook here).
// Secrets come from the environment (pm2 loads /opt/afec-gambit/bot.env): TG_BOT_TOKEN, TG_WEBHOOK_SECRET. Never logged.
'use strict';
const http = require('http'), crypto = require('crypto');
const TOKEN = process.env.TG_BOT_TOKEN || '';
const SECRET = process.env.TG_WEBHOOK_SECRET || '';
const APP = process.env.APP_URL || 'https://gambit.playtraderscity.com';
// Cache-busting: the button URL carries the deployed commit (?v=abc1234), read from git on every /start so each deploy gets a fresh URL.
const { execFileSync } = require('child_process');
function appUrl() {
  let v = '';
  try { v = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: __dirname + '/..', timeout: 3000 }).toString().trim(); } catch (e) {}
  return APP.replace(/\/$/, '') + '/' + (v ? '?v=' + v : '');
}
const PORT = +(process.env.BOT_PORT || 3042);
if (!TOKEN || !SECRET) { console.error('TG_BOT_TOKEN and TG_WEBHOOK_SECRET must be set'); process.exit(1); }

const api = (method, body) => fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
}).then(r => r.json()).catch(e => ({ ok: false, error: e.message }));

const file = form => fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: 'POST', body: form, signal: AbortSignal.timeout(300000) })
  .then(r => r.json()).catch(e => ({ ok: false, error: e.name === 'TimeoutError' ? 'it took too long' : 'no connection to Telegram' }));
const backup = require('./backup.js'), tg = { api, file };
setTimeout(() => backup.tick(tg), 20000).unref(); setInterval(() => backup.tick(tg), 600000).unref();

const playBtn = () => ({ inline_keyboard: [[{ text: '♟ Play Gambit', web_app: { url: appUrl() } }]] });
const WELCOME = 'Welcome to Gambit, your chess coach powered by Stockfish.\n\nIt suggests a move before you play, explains why, and shows what happens next. Tap Play to start.';

async function handle(u) {
  const m = u.message;
  if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') return;
  const cmd = m.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
  if (cmd === '/backup' && await backup.command(m, tg)) return;
  if (cmd === '/start' || cmd === '/play') {
    const r = await api('sendMessage', { chat_id: m.chat.id, text: WELCOME, reply_markup: playBtn() });
    if (!r.ok) console.error(new Date().toISOString(), 'sendMessage failed:', r.description || r.error);
  }
}
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/tg/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true}'); }
  if (req.method !== 'POST' || req.url.split('?')[0] !== '/tg/webhook') { res.writeHead(404); return res.end(); }
  if (!safeEq(req.headers['x-telegram-bot-api-secret-token'] || '', SECRET)) { res.writeHead(401); return res.end(); }
  let n = 0, buf = [];
  req.on('data', c => { n += c.length; if (n > 64 * 1024) req.destroy(); else buf.push(c); });
  req.on('end', () => {
    let u = null; try { u = JSON.parse(Buffer.concat(buf).toString('utf8')); } catch (e) {}
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); // ack fast; reply afterwards
    if (u) handle(u).catch(e => console.error('handle error:', e.message));
  });
}).listen(PORT, '127.0.0.1', () => console.log(new Date().toISOString(), `afec-gambit-bot listening on 127.0.0.1:${PORT}`));
