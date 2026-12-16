// Aplica o tema salvo antes da renderização (evita "piscar" ao carregar). Tema escuro é o padrão.
(function () {
  try {
    var t = localStorage.getItem('wtp-theme');
    document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  } catch (e) {}
})();
