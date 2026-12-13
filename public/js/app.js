const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#e8d8fa');
  tg.setBackgroundColor('#f4e6f7');
}

const hatchButton = document.getElementById('hatchButton');
const nestStatus = document.getElementById('nestStatus');
const timer = document.getElementById('timer');

hatchButton.addEventListener('click', () => {
  alert('Гнездо будет подключено к серверной игровой системе на следующем этапе.');
});

document.getElementById('profileButton').addEventListener('click', () => {
  alert('Профиль появится после подключения Telegram-авторизации.');
});
