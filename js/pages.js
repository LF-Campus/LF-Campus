const vide = (txt, lien = true) => `<div class="vide"><p>${txt}</p>${lien ? '<a class="btn" href="ressources.html">Parcourir les ressources</a>' : ''}</div>`;
const liste = items => items.map(e => docRow(e)).join('');
const mesFavoris = async () => {
  const [favorites, resources] = await Promise.all([Perso.favs(), Epreuves.all()]);
  return resources.filter(resource => favorites.includes(resource.id));
};
const countOfflineDocuments = async () => (await Epreuves.offlineList()).length;

const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byRecent = (a, b) =>
  String(b.ajouteLe || '').localeCompare(String(a.ajouteLe || '')) ||
  (Number(b.annee) || 0) - (Number(a.annee) || 0) ||
  String(a.titre || '').localeCompare(String(b.titre || ''), 'fr');

const PAGES_PRIVEES = new Set(['accueil.html', 'ressources.html', 'favoris.html', 'telechargements.html', 'profil.html', 'admin.html', 'epreuve.html']);
const safeNext = () => {
  const raw = new URLSearchParams(location.search).get('next') || '';
  const page = raw.split(/[?#]/)[0];
  return page === page.split('/').pop() && PAGES_PRIVEES.has(page) ? raw : 'accueil.html';
};

const bindPwdToggles = () => {
  $$('[data-pwd]').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = btn.closest('.pwd').querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
      btn.textContent = show ? 'Masquer' : 'Afficher';
    });
  });
};

const retourHref = () => {
  try {
    const r = new URL(document.referrer);
    if (r.origin === location.origin) {
      const page = r.pathname.split('/').pop();
      if (PAGES_PRIVEES.has(page)) return r.href;
    }
  } catch { /* referrer absent ou invalide */ }
  return 'ressources.html';
};

const Pages = {
  async index() {
    try {
      if (await Auth.current()) location.replace('accueil.html');
    } catch (error) {
      console.error('Session check failed on public landing page:', error);
    }
  },

  async connexion() {
    try {
      if (await Auth.current()) return location.replace(safeNext());
    } catch (error) {
      $('#err').textContent = error.message;
    }
    const f = $('#f'), next = new URLSearchParams(location.search).get('next'), lien = $('#lien-inscription');
    if (next && lien) lien.href = 'inscription.html?next=' + encodeURIComponent(next);
    bindPwdToggles();
    f.addEventListener('input', () => { $('#err').textContent = ''; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(f);
      const btn = f.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await Auth.login(fd.get('email'), fd.get('mdp'));
        location.href = safeNext();
      } catch (error) {
        $('#err').textContent = error.message;
      } finally {
        btn.disabled = false;
      }
    });
  },

  async inscription() {
    try {
      if (await Auth.current()) return location.replace(safeNext());
    } catch (error) {
      $('#err').textContent = error.message;
    }
    const f = $('#f'), next = new URLSearchParams(location.search).get('next'), lien = $('#lien-connexion');
    if (next && lien) lien.href = 'connexion.html?next=' + encodeURIComponent(next);
    bindPwdToggles();
    f.addEventListener('input', () => { $('#err').textContent = ''; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      if (d.mdp.length < 8) return ($('#err').textContent = 'Le mot de passe doit contenir au moins 8 caractères.');
      if (d.mdp !== d.mdp2) return ($('#err').textContent = 'Les deux mots de passe ne correspondent pas.');
      const btn = f.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        await Auth.register({ nom: d.nom, email: d.email, filiere: d.filiere, niveau: d.niveau, mdp: d.mdp });
        location.href = safeNext();
      } catch (error) {
        $('#err').textContent = error.message;
      } finally {
        btn.disabled = false;
      }
    });
  },

  async accueil() {
    const u = Auth.user;
    const [all, favorites, nbD] = await Promise.all([Epreuves.all(), mesFavoris(), countOfflineDocuments()]);
    const nbF = favorites.length;
    const recents = [...all].sort(byRecent).slice(0, 4);
    const stat = (ic, n, l, tone) => `<article class="stat dashboard-stat ${tone}"><span class="ico">${icon(ic, '')}</span><div><b>${fr(n)}</b><small>${l}</small></div></article>`;
    $('#main').innerHTML = `<header class="hero dashboard-hero"><div class="bar"><button class="ib" data-menu aria-label="Ouvrir le menu" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false">${icon('menu')}</button><a class="avatar" href="profil.html" aria-label="Mon profil">${esc(initiales(u.nom))}</a></div>
      <div class="dashboard-welcome"><p class="dashboard-kicker">Tableau de bord</p><h1 class="salut">Bonjour, ${esc(u.nom.split(' ')[0])} 👋</h1><p>Voici les ressources disponibles pour poursuivre vos études.</p></div>
      <form class="search dashboard-search" id="sf" role="search">${icon('search')}<input name="q" type="search" placeholder="Rechercher une épreuve ou une matière..." aria-label="Rechercher un document" maxlength="120"><button type="submit" aria-label="Lancer la recherche"><span aria-hidden="true">→</span></button></form></header>
      <section class="dashboard-content">
        <div class="stats dashboard-stats">${stat('file', all.length, 'Documents disponibles', 'stat-marine')}${stat('star', nbF, 'Favoris enregistrés', 'stat-bordeaux')}${stat('download', nbD, 'Disponibles hors ligne', 'stat-or')}</div>
        <div class="dashboard-grid">
          <section class="dashboard-panel dashboard-favorites">
            <div class="sec-h"><div><p class="panel-kicker">Votre espace</p><h2>Accès rapide</h2></div></div>
            <a class="qa" href="favoris.html"><span class="ico">${icon('star', 'on')}</span><div><strong>Mes favoris</strong><small>${pluriel(nbF, 'épreuve sauvegardée')}</small></div>${icon('chev')}</a>
            <a class="qa qa-secondary" href="telechargements.html"><span class="ico">${icon('download', '')}</span><div><strong>Mes documents hors ligne</strong><small>${pluriel(nbD, 'document enregistré')}</small></div>${icon('chev')}</a>
          </section>
          <section class="dashboard-panel dashboard-summary">
            <p class="panel-kicker">Votre progression</p><h2>Continuez à réviser</h2>
            <p>Explorez les ressources de votre filière et ajoutez vos documents utiles à vos favoris.</p>
            <a class="dashboard-link" href="ressources.html">Voir toutes les ressources <span aria-hidden="true">→</span></a>
          </section>
        </div>
        <section class="dashboard-panel dashboard-recent"><div class="sec-h"><div><p class="panel-kicker">Bibliothèque</p><h2>Derniers documents</h2></div><a class="voir" href="ressources.html">Voir tout</a></div><div id="liste" class="doc-grid">${liste(recents)}</div></section>
      </section>`;
    $('#sf').addEventListener('submit', ev => { ev.preventDefault(); location.href = 'ressources.html?q=' + encodeURIComponent(new FormData(ev.target).get('q')); });
    bindDocs($('#main'), () => {});
  },

  async ressources() {
    const all = await Epreuves.all(), niveaux = ['Tous', 'L1', 'L2', 'L3', 'M1', 'M2'];
    const champs = [['filiere', 'Toutes les filières'], ['matiere', 'Toutes les matières'], ['annee', 'Toutes les années'], ['type', 'Tous les types']];
    const params = new URLSearchParams(location.search);
    const paramNiv = params.get('niv');
    let niv = niveaux.includes(paramNiv) ? paramNiv : '';
    const sel = k => $('#s-' + k);

    $('#main').innerHTML = hero('Ressources', `<div class="chips">${niveaux.map(n => { const v = n === 'Tous' ? '' : n; return `<button class="chip" data-niv="${v}" aria-pressed="${v === niv}">${n}</button>`; }).join('')}</div>
      <label class="search">${icon('search')}<input id="q" type="search" placeholder="Rechercher un document..." aria-label="Rechercher un document" maxlength="120" value="${esc(params.get('q') || '')}"></label>`) +
      `<section class="sec"><h2 class="sr-only">Résultats de la recherche</h2><div class="sels">${champs.map(([k, l]) => `<select id="s-${k}" class="field" aria-label="${l}"><option value="">${l}</option>${[...new Set([...all.map(e => e[k]).filter(v => v !== undefined && v !== null && v !== ''), ...(k === 'filiere' ? ['Tronc commun'] : [])])].sort().map(v => `<option value="${esc(v)}"${params.get(k) === String(v) ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`).join('')}</div>
      <div class="filters-head"><p id="nb" class="sous" aria-live="polite"></p><button class="voir" id="reset" type="button" hidden>Réinitialiser</button></div><div id="liste" class="doc-grid"></div></section>`;

    const syncUrl = () => {
      const usp = new URLSearchParams();
      const qv = $('#q').value.trim();
      if (qv) usp.set('q', qv);
      if (niv) usp.set('niv', niv);
      champs.forEach(([k]) => { const v = sel(k).value; if (v) usp.set(k, v); });
      const qs = usp.toString();
      const base = location.href.split(/[?#]/)[0];
      try { history.replaceState(null, '', base + (qs ? '?' + qs : '')); } catch { /* file:// */ }
    };

    const draw = () => {
      const q = norm($('#q').value.trim());
      const items = all
        .filter(e => !niv || e.niveau === niv)
        .filter(e => champs.every(([k]) => !sel(k).value || String(e[k]) === sel(k).value))
        .filter(e => !q || norm(`${e.titre} ${e.matiere} ${e.filiere} ${e.type} ${e.annee}`).includes(q))
        .sort((a, b) => (Number(b.annee) || 0) - (Number(a.annee) || 0) || String(a.titre || '').localeCompare(String(b.titre || ''), 'fr'));
      $('#nb').textContent = pluriel(items.length, 'document');
      $('#liste').innerHTML = items.length ? liste(items) : vide('Aucune épreuve ne correspond à votre recherche. Modifiez ou retirez un filtre.', false);
      $('#reset').hidden = !($('#q').value.trim() || niv || champs.some(([k]) => sel(k).value));
      syncUrl();
    };

    let debounce;
    $('#q').addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(draw, 120); });
    $('#main').addEventListener('change', ev => { if (ev.target.matches('select')) draw(); });
    $('#main').addEventListener('click', ev => {
      const c = ev.target.closest('[data-niv]'); if (!c) return;
      niv = c.dataset.niv;
      $$('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === c)));
      draw();
    });
    $('#reset').addEventListener('click', () => {
      $('#q').value = ''; niv = '';
      champs.forEach(([k]) => { sel(k).value = ''; });
      $$('.chip').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.niv === '')));
      draw(); $('#q').focus();
    });

    draw(); bindDocs($('#main'), draw);
  },

  async favoris() {
    const items = await mesFavoris();
    $('#main').innerHTML = hero('Mes favoris') + `<section class="sec"><h2 class="sr-only">Mes favoris</h2><div class="doc-grid">${items.length ? liste(items) : vide('Aucun favori pour l\'instant. Ouvrez une épreuve et touchez « Ajouter aux favoris ».')}</div></section>`;
    bindDocs($('#main'), () => {});
  },

  async telechargements({ offlineOnly = false } = {}) {
    const draw = async (isOfflineOnly = false) => {
      const items = await Epreuves.offlineList();
      $('#main').innerHTML = (isOfflineOnly
        ? `<header class="hero slim"><h1>Mes documents hors ligne</h1><p>Mode hors ligne — documents enregistrés sur cet appareil.</p></header>`
        : hero('Mes documents hors ligne')) +
        `<section class="sec"><h2 class="sr-only">Documents hors ligne</h2>${items.length
        ? `<div class="sec-h"><span class="sous">${pluriel(items.length, 'document enregistré')}</span>${isOfflineOnly ? '' : '<button class="voir" id="clear" type="button">Tout retirer de cet appareil</button>'}</div><div class="doc-grid">` +
          items.map(e => docRow({ ...e, offlineRead: true, removeOffline: true }, {
            note: 'Enregistré le ' + new Date(e.savedAt).toLocaleDateString('fr-FR')
          })).join('') + '</div>'
        : vide(isOfflineOnly
          ? 'Aucun document enregistré sur cet appareil. Reconnectez-vous pour enregistrer des ressources.'
          : 'Aucun document enregistré pour le moment. Quand vous êtes connecté, utilisez l’icône d’enregistrement d’une ressource pour la consulter hors ligne.', !isOfflineOnly)}
        <p class="sous note-donnees">Les documents restent dans le stockage de ce navigateur. Ils ne sont pas ajoutés au dossier Téléchargements et peuvent disparaître si les données du site sont effacées.</p></section>`;
      $('#clear')?.addEventListener('click', async () => {
        if (!confirm('Retirer tous les documents hors ligne de cet appareil ?')) return;
        try {
          await Epreuves.clearOffline();
          await draw(isOfflineOnly);
          toast('Documents retirés de cet appareil.');
        } catch (error) {
          toast(error.message);
        }
      });
    };
    await draw(offlineOnly);
    bindDocs($('#main'), () => draw(offlineOnly));
  },

  async telechargementsOffline() {
    await this.telechargements({ offlineOnly: true });
  },

  async epreuve() {
    const [e, u, favorites] = await Promise.all([
      Epreuves.get(new URLSearchParams(location.search).get('id')),
      Auth.current(),
      Perso.favs()
    ]);
    const retour = `<div class="bar light"><a class="ib dark" href="${esc(retourHref())}" aria-label="Retour à la liste">${icon('back')}</a></div>`;
    if (!e) { $('#main').innerHTML = retour + `<section class="sec">${vide('Cette épreuve n\'existe plus.')}</section>`; return; }
    const draw = () => {
      const fav = favorites.includes(e.id);
      $('#main').innerHTML = retour + `<section class="detail">${pdf('xl')}<h1>${esc(e.titre)}</h1><p class="sous">${meta(e)}</p>
        <div class="tags"><span class="tag">${esc(e.filiere)}</span><span class="tag">${esc(e.niveau)}</span><span class="tag">${esc(e.type)}</span><span class="tag">${e.annee}</span></div>
        <h2>Description</h2><p class="desc">${esc(e.type)} de ${esc(e.matiere)} (${e.annee}), filière ${esc(e.filiere)}, niveau ${esc(e.niveau)}. Consultez le document dans l’application ou enregistrez-le dans cet appareil pour le lire hors ligne.</p>
        <button class="btn full" id="offline" type="button">${icon('download')} Enregistrer pour consultation hors ligne</button>
        <button class="btn alt full" id="view">Consulter dans l’application</button>
        <button class="btn alt full" id="fav" aria-pressed="${fav}">${icon('star', fav ? 'on' : '')} ${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>
        ${u.role === 'admin' ? `<button class="btn danger full" id="del">${icon('trash')} Supprimer cette épreuve</button>` : ''}</section>`;
      $('#offline').onclick = async ev => {
        const button = ev.currentTarget;
        button.disabled = true;
        try {
          await Epreuves.saveOffline(e.id);
          toast('Document enregistré sur cet appareil pour une consultation hors ligne.');
        } catch (error) {
          toast(error.message || 'Impossible d’enregistrer ce document hors ligne.');
        } finally {
          button.disabled = false;
        }
      };
      $('#view').onclick = () => openViewer(e.id);
      $('#fav').onclick = async () => {
        try {
          const result = await Perso.toggleFav(e.id);
          if (result) favorites.push(e.id);
          else favorites.splice(favorites.indexOf(e.id), 1);
          toast(result ? 'Ajouté aux favoris' : 'Retiré des favoris');
          draw();
        } catch (error) {
          toast(error.message);
        }
      };
      $('#del')?.addEventListener('click', async () => {
        if (!confirm('Supprimer cette épreuve ? Vous pourrez la restaurer depuis l’administration.')) return;
        try {
          await Epreuves.remove(e.id);
          location.href = 'ressources.html';
        } catch (error) {
          toast(error.message);
        }
      });
    };
    draw();
  },

  async profil() {
    const u = Auth.user;
    const [favorites, offlineCount] = await Promise.all([mesFavoris(), countOfflineDocuments()]);
    const row = (l, v) => `<div class="info"><span>${l}</span><strong>${esc(v)}</strong></div>`;
    $('#main').innerHTML = `<header class="hero slim center"><div class="bar"><button class="ib" data-menu aria-label="Ouvrir le menu" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false">${icon('menu')}</button><h1>Mon profil</h1><span class="ib" style="background:none"></span></div>
      <span class="avatar xl">${esc(initiales(u.nom))}</span><h2 class="nom">${esc(u.nom)}</h2><p>${esc(pseudo(u))}</p>
      <div class="pstats"><div><b>${favorites.length}</b><span>Favoris</span></div><div><b>${offlineCount}</b><span>Hors ligne</span></div><div><b>${esc(u.niveau || '—')}</b><span>Niveau</span></div></div></header>
      <section class="sec"><a class="mrow" href="favoris.html">${icon('star')}<span>Mes favoris</span>${icon('chev')}</a>
        <a class="mrow" href="telechargements.html">${icon('download')}<span>Mes documents hors ligne</span>${icon('chev')}</a>
        ${u.role === 'admin' ? `<a class="mrow" href="admin.html">${icon('plus')}<span>Administration</span>${icon('chev')}</a>` : ''}
        <div class="mrow" style="display:block;padding:4px 0">${row('E-mail', u.email)}${row('Filière', u.filiere)}${row('Rôle', u.role === 'admin' ? 'Administrateur' : 'Étudiant')}</div>
        <p class="sous note-donnees">Votre compte, vos favoris et votre historique sont synchronisés avec le serveur.</p>
        <button class="mrow out" id="out">${icon('logout')}<span>Se déconnecter</span></button></section>`;
    $('#out').onclick = async () => {
      try {
        await Auth.logout();
        location.href = 'index.html';
      } catch (error) {
        toast(error.message);
      }
    };
  },

  async admin() {
    const resources = await Epreuves.all();
    $('#main').innerHTML = hero('Administration') + `<section class="sec"><p class="sous">Ajoutez, supprimez et restaurez les ressources enregistrées sur le serveur.</p>
      <form id="f" class="form" style="margin-top:12px" autocomplete="off">
        <label>Titre<input class="field" name="titre" maxlength="120" required></label>
        <label>Matière<input class="field" name="matiere" maxlength="60" required></label>
        <label>Filière<input class="field" name="filiere" list="filieres" maxlength="60" required></label>
        <datalist id="filieres">${[...new Set(['Tronc commun', ...resources.map(e => e.filiere)])].map(v => `<option value="${esc(v)}">`).join('')}</datalist>
        <label>Niveau<select class="field" name="niveau">${['L1', 'L2', 'L3', 'M1', 'M2'].map(n => `<option>${n}</option>`).join('')}</select></label>
        <label>Année<input class="field" name="annee" type="number" min="2000" max="2100" value="${new Date().getFullYear()}" required></label>
        <label>Type<select class="field" name="type">${['Examen', 'Devoir', 'TD', 'TP', 'Rattrapage', 'Corrigé'].map(n => `<option>${n}</option>`).join('')}</select></label>
        <label>Fichier PDF (1,5 Mo max)<input class="field" name="fichier" type="file" accept="application/pdf" aria-describedby="fichier-aide" required></label>
        <small id="fichier-aide" class="sous">PDF uniquement, 1,5 Mo maximum. Le fichier sera envoyé au stockage sécurisé.</small>
        <p class="err" id="err" role="alert"></p>
        <button class="btn full" id="add" type="submit">Ajouter l'épreuve</button></form>
      <div class="sec-h" style="margin-top:20px"><h2>Épreuves en ligne</h2></div><div id="liste" class="doc-grid"></div>
      <div class="sec-h" style="margin-top:20px"><h2>Épreuves masquées</h2></div><div id="masquees" class="doc-grid"></div></section>`;

    const draw = async () => {
      const all = await Epreuves.all();
      $('#liste').innerHTML = all.filter(e => !e.supprimeLe).sort(byRecent).map(e => docRow(e, { del: true })).join('') || vide('Aucune épreuve en ligne.', false);
    };
    const drawMasquees = async () => {
      const h = await Epreuves.hidden();
      $('#masquees').innerHTML = h.length
        ? h.map(e => docRow(e, { restore: true })).join('')
        : '<p class="sous">Aucune épreuve masquée.</p>';
    };
    const refresh = async () => { await Promise.all([draw(), drawMasquees()]); };

    await refresh(); bindDocs($('#main'), refresh);
    $('#f').addEventListener('submit', async ev => {
      ev.preventDefault();
      const f = ev.target, fd = new FormData(f), file = fd.get('fichier'), err = $('#err'), btn = $('#add');
      const titre = String(fd.get('titre') || '').trim();
      const matiere = String(fd.get('matiere') || '').trim();
      const filiere = String(fd.get('filiere') || '').trim();
      const annee = Number(fd.get('annee'));

      if (!titre || !matiere || !filiere) return (err.textContent = 'Remplissez le titre, la matière et la filière.');
      if (!Number.isInteger(annee) || annee < 2000 || annee > 2100) return (err.textContent = 'Indiquez une année valide.');
      if (!(file instanceof File) || file.type !== 'application/pdf') return (err.textContent = 'Choisissez un fichier PDF valide.');
      if (file.size > 1.5 * 1024 * 1024) return (err.textContent = 'Ce fichier dépasse 1,5 Mo.');
      if (file.size < 5 || new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== '%PDF-') {
        return (err.textContent = 'Le fichier ne semble pas être un PDF valide.');
      }

      err.textContent = '';
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      const libelle = btn.textContent;
      btn.textContent = 'Ajout en cours…';

      try {
        await Epreuves.add({
          titre,
          matiere,
          filiere,
          niveau: fd.get('niveau'),
          annee,
          type: fd.get('type'),
          fichier: file
        });
        f.reset();
        toast('Épreuve ajoutée');
        await refresh();
      } catch (error) {
        err.textContent = error.message || 'Impossible d’envoyer ce fichier PDF.';
      } finally {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.textContent = libelle;
      }
    });
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const p = document.body.dataset.page, publique = ['index', 'connexion', 'inscription'].includes(p);
  void (async () => {
    try {
      if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(error => {
          console.error('Unable to register offline support:', error);
        });
      }
      const u = await Auth.current();
      if (p === 'telechargements' && !u) return Pages.telechargementsOffline();
      if (!publique) {
        if (!u) {
          const next = encodeURIComponent(location.pathname.split('/').pop() + location.search);
          return location.replace('connexion.html?next=' + next);
        }
        if (p === 'admin' && u.role !== 'admin') return location.replace('accueil.html');
        Shell.mount(p);
      }
      await Pages[p]?.();
    } catch (error) {
      console.error(`Unable to load ${p} page:`, error);
      if (p === 'telechargements') {
        try {
          return await Pages.telechargementsOffline();
        } catch (offlineError) {
          console.error('Unable to load offline documents:', offlineError);
        }
      }
      const main = $('#main');
      if (main) {
        main.innerHTML = `<section class="sec"><div class="vide"><p role="alert">${esc(error.message || 'Une erreur est survenue.')}</p><button class="btn" type="button" data-retry>Réessayer</button></div></section>`;
        main.querySelector('[data-retry]').addEventListener('click', () => location.reload());
      } else {
        const err = $('#err');
        if (err) err.textContent = error.message;
      }
    }
  })();
});
