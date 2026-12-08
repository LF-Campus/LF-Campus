(function () {
  const loader = document.getElementById('brand-loader');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const delay = reduceMotion ? 150 : 1600;
  window.addEventListener('load', () => {
    window.setTimeout(() => {
      loader?.classList.add('is-leaving');
      document.body.classList.remove('is-loading');
      window.setTimeout(() => loader?.remove(), reduceMotion ? 80 : 650);
    }, delay);
  });
})();
