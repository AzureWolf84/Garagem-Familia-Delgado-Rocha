// Aplica o tema antes da primeira pintura (evita o "flash" claro para quem usa o tema escuro).
// O app grava a preferência em 'garagemTheme' sempre que o tema muda (ver applyTheme em app.js).
(function () {
  try {
    var t = localStorage.getItem('garagemTheme') || 'system';
    var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch (e) {}
})();
