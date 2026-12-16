// Aplica o tema salvo antes da renderização (evita "piscar" ao carregar). Tema claro é o padrão.
(function () {
  try {
    var t = localStorage.getItem('wtp-theme');
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
  } catch (e) {}
})();
