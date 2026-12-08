(function () {
  try {
    let theme = localStorage.getItem('ec_theme');
    if (!theme) {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', theme);
  } catch (error) {
    console.error('Unable to load saved theme:', error);
  }
})();
