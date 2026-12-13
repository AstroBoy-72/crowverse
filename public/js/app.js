function getTelegramWebApp() {
  return window.Telegram?.WebApp || null;
}

const foodElement = document.getElementById('food');
const birdsElement = document.getElementById('birds');
const roomsElement = document.getElementById('rooms');
const nestStatus = document.getElementById('nestStatus');
const hatchButton = document.getElementById('hatchButton');
const timer = document.getElementById('timer');
const profileButton = document.getElementById('profileButton');

let currentPlayer = null;

const tg = getTelegramWebApp();

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#e8d8fa');
  tg.setBackgroundColor('#f4e6f7');
}

function showError(message) {
  nestStatus.textContent = message;
  hatchButton.disabled = true;
}

async function loadPlayer() {
  const tg = getTelegramWebApp();

  if (!tg) {
    showError('Диагностика: Telegram WebApp SDK не найден.');
    profileButton.textContent = 'SDK не найден';
    return;
  }

  if (!tg.initData) {
    showError(
      'Диагностика: Telegram WebApp найден, но initData пустой. ' +
      'Платформа: ' + (tg.platform || 'неизвестна') +
      '. Версия: ' + (tg.version || 'неизвестна')
    );
    profileButton.textContent = 'Нет initData';
    return;
  }

  hatchButton.disabled = true;
  nestStatus.textContent = 'Подключаем твой аккаунт...';

  try {
    const response = await fetch('/api/auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        initData: tg.initData
      })
    });

    const data = await response.json();

    if (!response.ok || !data.authenticated) {
      throw new Error(data.error || 'Ошибка авторизации.');
    }

    currentPlayer = data.player;

    foodElement.textContent = data.food.toLocaleString('ru-RU');
    birdsElement.textContent = data.crows;
    roomsElement.textContent = data.rooms;

    profileButton.textContent = data.player.displayName;

    if (data.nest?.status === 'incubating') {
      nestStatus.textContent = 'Яйцо высиживается';
    } else if (data.nest?.status === 'hatched') {
      nestStatus.textContent = 'Твоя первая ворона уже вылупилась!';
    } else {
      nestStatus.textContent = 'Аккаунт готов! Твоё первое гнездо ждёт.';
    }

    hatchButton.disabled = false;
  } catch (error) {
    console.error('CROWVERSE auth:', error);
    showError(error.message || 'Не удалось подключиться к игре.');
  }
}

profileButton.addEventListener('click', () => {
  if (currentPlayer) {
    alert(`Игрок: ${currentPlayer.displayName}`);
  } else {
    alert('Сначала открой игру через Telegram.');
  }
});

hatchButton.addEventListener('click', () => {
  alert('Авторизация работает. Высиживание подключим следующим этапом.');
});

loadPlayer();
