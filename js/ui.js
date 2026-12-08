const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>', chev: '<path d="M9 18l6-6-6-6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
};
const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

const initiales = n => {
  const mots = String(n || '').trim().split(/\s+/).filter(Boolean);
  return (mots.map(w => w[0]).slice(0, 2).join('') || '?').toUpperCase();
};
const pseudo = u => {
  const local = String(u && u.email || '').split('@')[0];
  return local ? '@' + local : '@etudiant';
};
const fr = n => Number(n || 0).toLocaleString('fr-FR');
const pluriel = (n, mot) => `${fr(n)} ${mot}${Number(n) === 1 ? '' : 's'}`;
const taille = k => k >= 1024 ? (k / 1024).toFixed(1).replace('.', ',') + ' Mo' : k + ' Ko';
const meta = e => `${taille(e.taille || 0)} • PDF`;
const pdf = (c = '') => `<span class="pdf ${c}">${icon('file')}<b>PDF</b></span>`;

function toast(m, duration = 2200) {
  let t = $('#toast');
  if (!t) { document.body.insertAdjacentHTML('beforeend', '<div id="toast" role="status"></div>'); t = $('#toast'); }
  t.textContent = m; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), duration);
}

function hero(titre, extra = '') {
  return `<header class="hero slim"><div class="bar"><button class="ib" data-menu aria-label="Ouvrir le menu" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false">${icon('menu')}</button><span class="ib" aria-hidden="true" style="background:none"></span></div><h1 class="sr-only">${titre}</h1>${extra}</header>`;
}

function docRow(e, { del = false, restore = false, note = '' } = {}) {
  let action;
  if (del) {
    action = `<button class="dl danger" data-act="del" data-id="${esc(e.id)}" aria-label="Supprimer ${esc(e.titre)}">${icon('trash')}</button>`;
  } else if (restore) {
    action = `<button class="dl" data-act="restore" data-id="${esc(e.id)}" aria-label="Restaurer ${esc(e.titre)}">${icon('back')}</button>`;
  } else if (e.removeOffline) {
    action = `<button class="dl danger" data-act="remove-offline" data-id="${esc(e.id)}" aria-label="Retirer ${esc(e.titre)} de cet appareil">${icon('trash')}</button>`;
  } else {
    action = `<button class="dl" data-act="offline" data-id="${esc(e.id)}" aria-label="Enregistrer ${esc(e.titre)} pour consultation hors ligne">${icon('download')}</button>`;
  }
  const content = `${pdf()}<div><h3>${esc(e.titre)}</h3><p>${meta(e)}</p>${note ? `<p>${esc(note)}</p>` : ''}</div>`;
  const main = e.offlineRead
    ? `<button class="doc-main doc-main-button" data-act="read-offline" data-id="${esc(e.id)}" data-title="${esc(e.titre)}" aria-label="Lire ${esc(e.titre)} hors ligne">${content}</button>`
    : `<a class="doc-main" href="epreuve.html?id=${encodeURIComponent(e.id)}">${content}</a>`;
  return `<article class="doc">${main}${action}</article>`;
}

function bindDocs(root, refresh) {
  root.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'offline') {
      try {
        await Epreuves.saveOffline(b.dataset.id);
        toast('Document enregistré sur cet appareil pour une consultation hors ligne.');
        await refresh();
      } catch (error) {
        toast(error.message || 'Impossible d’enregistrer ce document hors ligne.');
      }
    } else if (b.dataset.act === 'read-offline') {
      await openViewer(b.dataset.id, { offlineOnly: true, title: b.dataset.title });
    } else if (b.dataset.act === 'remove-offline') {
      try {
        await Epreuves.removeOffline(b.dataset.id);
        toast('Document retiré de cet appareil.');
        await refresh();
      } catch (error) {
        toast(error.message);
      }
    } else if (b.dataset.act === 'del' && confirm('Supprimer cette épreuve ?')) {
      try {
        await Epreuves.remove(b.dataset.id);
        toast('Épreuve supprimée');
        await refresh();
      } catch (error) {
        toast(error.message);
      }
    } else if (b.dataset.act === 'restore') {
      try {
        await Epreuves.restore(b.dataset.id);
        toast('Épreuve restaurée');
        await refresh();
      } catch (error) {
        toast(error.message);
      }
    }
  });
}

let activeViewerUrl = null;
async function openViewer(id, { offlineOnly = false, title = '' } = {}) {
  let e = null;
  if (!offlineOnly) {
    try {
      e = await Epreuves.get(id);
    } catch (error) {
      return toast(error.message);
    }
    if (!e) return toast('Cette épreuve n’existe plus.');
  }
  let d = $('#viewer');
  if (!d) {
    document.body.insertAdjacentHTML('beforeend', `<dialog id="viewer" aria-labelledby="viewer-title" aria-busy="true">
      <header class="viewer-toolbar">
        <div class="viewer-heading"><span class="viewer-kicker">Aperçu PDF</span><strong id="viewer-title"></strong></div>
        <div class="viewer-actions">
          <button class="viewer-close" type="button" data-close aria-label="Fermer l’aperçu">${icon('x')}</button>
        </div>
      </header>
      <div class="viewer-stage">
        <div class="viewer-loading" role="status" aria-live="polite"><span class="viewer-spinner" aria-hidden="true"></span><span data-viewer-status>Préparation du document…</span></div>
        <iframe title="Aperçu du document PDF"></iframe>
      </div>
    </dialog>`);
    d = $('#viewer');
    d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('[data-close]')) d.close(); });
    d.querySelector('iframe').addEventListener('load', ev => {
      if (!d.open || ev.currentTarget.src === 'about:blank') return;
      d.classList.add('loaded');
      d.setAttribute('aria-busy', 'false');
    });
    d.addEventListener('close', () => {
      d.querySelector('iframe').src = 'about:blank';
      d.classList.remove('loaded');
      d.setAttribute('aria-busy', 'false');
      if (activeViewerUrl) URL.revokeObjectURL(activeViewerUrl);
      activeViewerUrl = null;
    });
  }
  d.querySelector('#viewer-title').textContent = e?.titre || title || 'Document enregistré hors ligne';
  d.querySelector('[data-viewer-status]').textContent = 'Préparation du document…';
  d.classList.remove('loaded', 'viewer-error');
  d.setAttribute('aria-busy', 'true');
  d.showModal();
  try {
    const src = await Epreuves.documentUrl(id, { offlineOnly });
    if (!d.open) {
      URL.revokeObjectURL(src);
      return;
    }
    activeViewerUrl = src;
    d.querySelector('[data-viewer-status]').textContent = 'Chargement du document…';
    d.querySelector('iframe').src = `${src}#toolbar=0&navpanes=0`;
  } catch (error) {
    d.classList.add('viewer-error');
    d.querySelector('[data-viewer-status]').textContent = error.message || 'Impossible de charger cet aperçu.';
    d.setAttribute('aria-busy', 'false');
    toast(error.message || 'Impossible d’afficher ce document.');
  }
}

const Shell = { // menu latéral + barre du bas (le bouton central "+" n'existe que pour les admins)
  mount(page) {
    const u = Auth.user, adm = u.role === 'admin';
    const cur = { epreuve: 'ressources' }[page] || page;
    const L = (p, l, ic, c) => `<a href="${p}.html"${p === c ? ' aria-current="page"' : ''}>${icon(ic)}<span>${l}</span></a>`;
    const tabs = [L('accueil', 'Accueil', 'home', cur), L('ressources', 'Ressources', 'book', cur),
      adm ? `<a class="plus" href="admin.html" aria-label="Ajouter une épreuve">${icon('plus')}</a>` : '',
      L('telechargements', 'Hors ligne', 'download', cur), L('profil', 'Profil', 'user', cur)].join('');
    const menu = [L('accueil', 'Accueil', 'home', page), L('ressources', 'Ressources', 'book', page), L('favoris', 'Mes favoris', 'star', page),
      L('telechargements', 'Mes documents hors ligne', 'download', page), L('profil', 'Mon profil', 'user', page), adm ? L('admin', 'Administration', 'plus', page) : ''].join('');

    document.body.insertAdjacentHTML('afterbegin', `<div class="scrim" aria-hidden="true"></div><aside id="drawer" class="drawer" role="dialog" aria-modal="true" aria-label="Menu principal"><div class="d-top"><span class="marque sm">Élève <b>Campus</b></span><button class="ib" data-close aria-label="Fermer le menu">${icon('x')}</button></div><div class="d-user"><span class="avatar">${esc(initiales(u.nom))}</span><div><strong>${esc(u.nom)}</strong><small>${esc(pseudo(u))}</small></div></div><nav>${menu}</nav><button class="btn alt full" id="theme-drawer" type="button">${icon('moon')} Mode sombre</button>
<button class="btn alt full" data-install-app type="button" hidden>Installer Élève Campus</button>
<button class="btn full" id="logout">${icon('logout')} Se déconnecter</button></aside>`);
    document.body.insertAdjacentHTML('beforeend', `<nav class="tabs" aria-label="Navigation principale">${tabs}</nav>`);
    InstallApp.refresh();

    const dr = $('#drawer'), sc = $('.scrim');
    const focusables = () => $$('#drawer a[href], #drawer button:not([disabled])');
    let lastFocus = null;

    const set = open => {
      if (open === dr.classList.contains('open')) return;
      dr.classList.toggle('open', open);
      sc.classList.toggle('open', open);
      document.body.classList.toggle('no-scroll', open);
      document.body.classList.toggle('menu-open', open);
      $$('[data-menu]').forEach(b => b.setAttribute('aria-expanded', String(open)));
      if (open) {
        lastFocus = document.activeElement;
        requestAnimationFrame(() => {
          if (dr.classList.contains('open')) (dr.querySelector('[data-close]') || focusables()[0])?.focus();
        });
      } else if (lastFocus && lastFocus.isConnected) {
        lastFocus.focus();
      }
    };

    document.addEventListener('click', e => {
      if (e.target.closest('[data-menu]')) set(true);
      else if (e.target.closest('[data-close]') || e.target === sc) set(false);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (dr.classList.contains('open')) { e.preventDefault(); set(false); }
        return;
      }
      if (e.key !== 'Tab' || !dr.classList.contains('open')) return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    $('#logout').onclick = async () => {
      try {
        await Auth.logout();
        location.href = 'index.html';
      } catch (error) {
        toast(error.message);
      }
    };
    $('#theme-drawer')?.addEventListener('click', () => Theme.toggle());
    Theme.updateButton();
  }
};

let errorShown = false;
const erreurGlobale = () => {
  if (errorShown) return;
  errorShown = true;
  toast('Une erreur est survenue. Rechargez la page si le problème persiste.');
};
window.addEventListener('error', ev => { console.error(ev.error || ev.message); erreurGlobale(); });
window.addEventListener('unhandledrejection', ev => { console.error(ev.reason); erreurGlobale(); });
const Theme = {
  get() { return document.documentElement.getAttribute('data-theme') || 'light'; },
  set(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('ec_theme', t); } catch (e) {}
    this.updateButton();
  },
  toggle() { this.set(this.get() === 'dark' ? 'light' : 'dark'); },
  updateButton() {
    const dark = this.get() === 'dark';
    const label = dark ? 'Mode clair' : 'Mode sombre';
    const ic = dark ? 'sun' : 'moon';
    const btn = $('#theme-drawer');
    if (btn) btn.innerHTML = `${icon(ic)} ${label}`;
    const fab = $('#theme-fab');
    if (fab) { fab.innerHTML = icon(ic); fab.setAttribute('aria-pressed', String(dark)); fab.setAttribute('aria-label', label); }
  }
};

let deferredInstallPrompt = null;
const isAppleMobile = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobileDevice = () => isAppleMobile() || /Android|Mobile/i.test(navigator.userAgent);
const isAppInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const InstallApp = {
  refresh() {
    const show = !isAppInstalled() && (Boolean(deferredInstallPrompt) || isMobileDevice());
    $$('[data-install-app]').forEach(button => { button.hidden = !show; });
  }
};

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  InstallApp.refresh();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  InstallApp.refresh();
  toast('Élève Campus est installé sur cet appareil.');
});

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-install-app]');
  if (!button) return;
  if (deferredInstallPrompt) {
    const prompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') toast('Installation lancée.');
    InstallApp.refresh();
  } else if (isMobileDevice() && !isAppInstalled()) {
    const instructions = isAppleMobile()
      ? 'Sur iPhone/iPad, ouvrez le site dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».'
      : 'Dans le menu ⋮ du navigateur, choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».';
    toast(instructions, 6000);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (!document.querySelector('#theme-fab')) {
    document.body.insertAdjacentHTML('beforeend', `<button id="theme-fab" class="theme-fab" type="button" aria-label="Changer de thème" aria-pressed="false">${icon('moon')}</button>`);
    $('#theme-fab').addEventListener('click', () => Theme.toggle());
  }
  Theme.updateButton();
  InstallApp.refresh();
});
