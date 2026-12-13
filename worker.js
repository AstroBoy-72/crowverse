import { handleTelegramUpdate } from './bot.js';
import { Hono } from 'hono';

const app = new Hono();

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  return new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(message)
    )
  );
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyTelegram(initData, botToken) {
  if (!initData || !botToken) return null;

  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash');

  if (!receivedHash) return null;

  const authDate = Number(params.get('auth_date'));

  if (
    !Number.isFinite(authDate) ||
    Math.abs(Date.now() / 1000 - authDate) > 86400
  ) {
    return null;
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = await hmac(
    new TextEncoder().encode('WebAppData'),
    botToken
  );

  const calculatedHash = toHex(
    await hmac(secretKey, dataCheckString)
  );

  if (calculatedHash.length !== receivedHash.length) return null;

  let difference = 0;

  for (let i = 0; i < calculatedHash.length; i++) {
    difference |= calculatedHash.charCodeAt(i) ^ receivedHash.charCodeAt(i);
  }

  if (difference !== 0) return null;

  try {
    const user = JSON.parse(params.get('user') || '{}');

    if (!user.id || !user.first_name) return null;

    return user;
  } catch {
    return null;
  }
}

async function authenticate(c) {
  if (!c.env.DB || !c.env.BOT_TOKEN) {
    return c.json({
      error: 'Сервер пока не настроен для авторизации.'
    }, 503);
  }

  let body;

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Некорректный запрос.' }, 400);
  }

  const user = await verifyTelegram(
    body.initData,
    c.env.BOT_TOKEN
  );

  if (!user) {
    return c.json({
      error: 'Не удалось подтвердить аккаунт Telegram. Открой игру через бота.'
    }, 401);
  }

  const telegramId = String(user.id);
  const displayName = [
    user.first_name,
    user.last_name
  ].filter(Boolean).join(' ');

  try {
    await c.env.DB.prepare(`
      INSERT INTO players (telegram_id, telegram_username, display_name)
      VALUES (?, ?, ?)
      ON CONFLICT(telegram_id) DO NOTHING
    `).bind(
      telegramId,
      user.username || null,
      displayName
    ).run();

    const player = await c.env.DB.prepare(`
      SELECT id, telegram_id, telegram_username, display_name, created_at
      FROM players
      WHERE telegram_id = ?
    `).bind(telegramId).first();

    if (!player) {
      throw new Error('Player creation failed');
    }

    await c.env.DB.prepare(`
      INSERT INTO player_state (player_id, food)
      VALUES (?, 0)
      ON CONFLICT(player_id) DO NOTHING
    `).bind(player.id).run();

    await c.env.DB.prepare(`
      INSERT INTO rooms (player_id, room_number, is_unlocked)
      VALUES (?, 1, 1)
      ON CONFLICT(player_id, room_number) DO NOTHING
    `).bind(player.id).run();

    await c.env.DB.prepare(`
      INSERT INTO nests (player_id, status)
      VALUES (?, 'empty')
      ON CONFLICT(player_id) DO NOTHING
    `).bind(player.id).run();

    const state = await c.env.DB.prepare(`
      SELECT food FROM player_state WHERE player_id = ?
    `).bind(player.id).first();

    const crowCount = await c.env.DB.prepare(`
      SELECT COUNT(*) AS total FROM crows WHERE player_id = ?
    `).bind(player.id).first();

    const roomCount = await c.env.DB.prepare(`
      SELECT COUNT(*) AS total FROM rooms
      WHERE player_id = ? AND is_unlocked = 1
    `).bind(player.id).first();

    const nest = await c.env.DB.prepare(`
      SELECT status, started_at, ready_at
      FROM nests WHERE player_id = ?
    `).bind(player.id).first();

    return c.json({
      authenticated: true,
      player: {
        id: player.id,
        displayName: player.display_name,
        username: player.telegram_username
      },
      food: state?.food ?? 0,
      crows: crowCount?.total ?? 0,
      rooms: roomCount?.total ?? 1,
      nest
    });
  } catch (error) {
    console.error('Authentication error:', error);

    return c.json({
      error: 'Не удалось загрузить игровой профиль.'
    }, 500);
  }
}

app.post('/telegram/webhook', async (c) => {
  const secret = c.req.header('X-Telegram-Bot-Api-Secret-Token');

  if (!c.env.BOT_WEBHOOK_SECRET || secret !== c.env.BOT_WEBHOOK_SECRET) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  if (!c.env.BOT_TOKEN || !c.env.DB) {
    return c.json({ error: 'Bot is not configured' }, 503);
  }

  try {
    const update = await c.req.json();
    await handleTelegramUpdate(update, c.env);
    return c.json({ ok: true });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return c.json({ ok: false }, 500);
  }
});

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    app: 'CROWVERSE',
    database: Boolean(c.env.DB)
  });
});

app.post('/api/auth', authenticate);

app.get('/api/me', async (c) => {
  return authenticate(c);
});

app.get('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
