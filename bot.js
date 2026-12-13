const WEBAPP_URL = 'https://crowverse.dmitrukstanislav78.workers.dev';

const ABOUT_TEXT = `🐦‍⬛ <b>Добро пожаловать в CROWVERSE!</b>

CROWVERSE — это вселенная коллекционных ворон, где каждый игрок создаёт собственную историю, выращивает питомцев и собирает уникальную коллекцию.

🥚 Высиживай яйца и открывай новых ворон.
🐦 Собирай питомцев разных окрасов и редкости.
🏡 Создавай собственный воронник и открывай комнаты.
🍎 Корми ворон и развивай их.
💎 Собирай украшения: короны, кольца, цепочки и браслеты.
👑 Встречай особенных персонажей, включая Верховную ворону.
❤️ Создавай семейные связи между питомцами.
🏆 Открывай достижения и участвуй в событиях.

Это только начало большой вселенной. Новые возможности будут появляться постепенно!

<b>Твоя история начинается с одной вороны.</b>`;

const MENU = {
  inline_keyboard: [
    [{
      text: '🎮 Запустить игру',
      web_app: { url: WEBAPP_URL },
      style: 'primary'
    }],
    [
      { text: '📖 Об игре', callback_data: 'about' },
      { text: '👤 Мой профиль', callback_data: 'profile' }
    ]
  ]
};

async function telegram(env, method, data) {
  const response = await fetch(
    `https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }
  );

  const result = await response.json();

  if (!result.ok) {
    console.error('Telegram API error:', result.description);
  }

  return result;
}

async function sendMessage(env, chatId, text, extra = {}) {
  return telegram(env, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    ...extra
  });
}

async function showMenu(env, chatId) {
  await sendMessage(env, chatId, 'Меню CROWVERSE обновлено.', {
    reply_markup: { remove_keyboard: true }
  });

  return sendMessage(
    env,
    chatId,
    '🐦‍⬛ <b>CROWVERSE</b>\n\nДобро пожаловать во вселенную ворон!\n\nВыбери, что хочешь сделать:',
    { reply_markup: MENU }
  );
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

async function showProfile(env, chatId, user) {
  const telegramId = String(user.id);

  const player = await env.DB.prepare(`
    SELECT id, display_name, telegram_username
    FROM players
    WHERE telegram_id = ?
  `).bind(telegramId).first();

  if (!player) {
    return sendMessage(
      env,
      chatId,
      '👤 <b>Твой профиль ещё не создан.</b>\n\nСначала запусти игру и пройди первый вход. После этого здесь появится твоя статистика.',
      { reply_markup: MENU }
    );
  }

  const [state, crows, rooms] = await Promise.all([
    env.DB.prepare(
      'SELECT food FROM player_state WHERE player_id = ?'
    ).bind(player.id).first(),

    env.DB.prepare(
      'SELECT COUNT(*) AS total FROM crows WHERE player_id = ?'
    ).bind(player.id).first(),

    env.DB.prepare(
      'SELECT COUNT(*) AS total FROM rooms WHERE player_id = ? AND is_unlocked = 1'
    ).bind(player.id).first()
  ]);

  const username = player.telegram_username
    ? `@${escapeHtml(player.telegram_username)}`
    : 'не указан';

  const text = `👤 <b>МОЙ ПРОФИЛЬ CROWVERSE</b>

🐦 Игрок: ${escapeHtml(player.display_name)}
🔹 Telegram: ${username}

⭐ Звёзды: пока не подключены
🐛 Корм: ${(state?.food ?? 0).toLocaleString('ru-RU')}
🐦 Вороны: ${crows?.total ?? 0}
🏡 Комнаты: ${rooms?.total ?? 0}

Твой игровой профиль сохранён в CROWVERSE.`;

  return sendMessage(env, chatId, text, {
    reply_markup: MENU
  });
}

export async function handleTelegramUpdate(update, env) {
  if (update.callback_query) {
    const callback = update.callback_query;

    await telegram(env, 'answerCallbackQuery', {
      callback_query_id: callback.id
    });

    if (callback.data === 'back_menu') {
      return showMenu(env, callback.message.chat.id);
    }

    if (callback.data === 'about') {
      return sendMessage(env, callback.message.chat.id, ABOUT_TEXT, {
        reply_markup: {
          inline_keyboard: [
            [{ text: '↩ Назад в меню', callback_data: 'back_menu' }]
          ]
        }
      });
    }

    if (callback.data === 'profile') {
      return showProfile(env, callback.message.chat.id, callback.from);
    }

    return;
  }

  const message = update.message;
  if (!message?.chat || !message?.from) return;

  const text = (message.text || '').trim();

  if (text === '/start' || text.startsWith('/start ')) {
    return showMenu(env, message.chat.id);
  }

  if (text === '📖 Об игре') {
    return sendMessage(env, message.chat.id, ABOUT_TEXT, {
      reply_markup: {
        inline_keyboard: [
          [{ text: '↩ Назад в меню', callback_data: 'back_menu' }]
        ]
      }
    });
  }

  if (text === '👤 Мой профиль') {
    return showProfile(env, message.chat.id, message.from);
  }

  if (text === '🎮 Запустить игру') {
    return sendMessage(
      env,
      message.chat.id,
      'Нажми кнопку «🎮 Запустить игру» в меню ниже.',
      { reply_markup: MENU }
    );
  }

  return showMenu(env, message.chat.id);
}
