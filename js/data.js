const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_BASE = (
  window.EC_API_URL || (localHost ? `${window.location.protocol}//${window.location.hostname}:3000/api` : '/api')
).replace(/\/+$/, '');
const OFFLINE_CACHE = 'ec-offline-documents-v1';

const offlineRequest = id => new Request(
  new URL(`__offline__/${encodeURIComponent(id)}.pdf`, location.href).href
);

async function openOfflineCache() {
  if (!('caches' in window)) {
    throw new Error('Le stockage hors ligne n’est pas disponible dans ce navigateur.');
  }
  return caches.open(OFFLINE_CACHE);
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include'
    });
  } catch (error) {
    throw new ApiError('Impossible de joindre le serveur. Vérifiez que l’API est démarrée et que votre connexion fonctionne.');
  }

  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(result.error || 'La requête a échoué.', response.status);
  }
  return result;
}

const mapUser = user => ({
  id: user.id,
  nom: user.name,
  email: user.email,
  filiere: user.faculty,
  niveau: user.level,
  role: user.role
});

const mapResource = resource => ({
  id: resource.id,
  titre: resource.title,
  matiere: resource.subject,
  filiere: resource.faculty,
  niveau: resource.level,
  annee: Number(resource.year),
  type: resource.type,
  fichier: '',
  taille: Math.ceil(Number(resource.sizeBytes || 0) / 1024),
  telechargements: Number(resource.downloads || 0),
  ajouteLe: resource.addedAt,
  supprimeLe: resource.deletedAt || null,
  telechargeLe: resource.downloadedAt || null
});

const Auth = {
  user: undefined,

  normalizeEmail(value) {
    return String(value || '').trim().toLowerCase();
  },

  async current() {
    if (this.user !== undefined) return this.user;
    try {
      const { user } = await apiRequest('/auth/me');
      this.user = mapUser(user);
      return this.user;
    } catch (error) {
      if (error.status === 401) {
        this.user = null;
        return null;
      }
      throw error;
    }
  },

  async login(email, password) {
    const { user } = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: this.normalizeEmail(email), password: String(password) })
    });
    this.user = mapUser(user);
    return this.user;
  },

  async register(user) {
    const { user: created } = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: user.nom,
        email: this.normalizeEmail(user.email),
        password: String(user.mdp),
        faculty: user.filiere,
        level: user.niveau || 'L1'
      })
    });
    this.user = mapUser(created);
    return this.user;
  },

  async logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      this.user = null;
    }
  }
};

const Epreuves = {
  async all({ includeDeleted = false } = {}) {
    const items = [];
    let offset = 0;
    const limit = 100;
    while (true) {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (includeDeleted) params.set('includeDeleted', 'true');
      const result = await apiRequest(`/resources?${params}`);
      items.push(...result.items.map(mapResource));
      if (result.items.length < limit) break;
      offset += limit;
    }
    return items;
  },

  async get(id) {
    try {
      const { resource } = await apiRequest(`/resources/${encodeURIComponent(id)}`);
      return mapResource(resource);
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  },

  async pdfBlob(id) {
    let response;
    try {
      response = await fetch(`${API_BASE}/resources/${encodeURIComponent(id)}/file`, {
        credentials: 'include'
      });
    } catch {
      throw new ApiError('Connexion internet requise pour récupérer ce document.');
    }
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new ApiError(result.error || 'Impossible de charger ce document.', response.status);
    }
    const blob = await response.blob();
    const signature = new TextDecoder().decode(await blob.slice(0, 5).arrayBuffer());
    if (signature !== '%PDF-') throw new ApiError('Le document reçu n’est pas un PDF valide.');
    return blob;
  },

  async saveOffline(id) {
    const resource = await this.get(id);
    if (!resource) throw new ApiError('Cette ressource n’existe plus.', 404);
    const blob = await this.pdfBlob(id);
    const cache = await openOfflineCache();
    const savedAt = new Date().toISOString();
    const metadata = encodeURIComponent(JSON.stringify({ resource, savedAt }));
    await cache.put(offlineRequest(id), new Response(blob, {
      headers: {
        'Content-Type': 'application/pdf',
        'X-EC-Metadata': metadata
      }
    }));
    return { ...resource, savedAt };
  },

  async offlineList() {
    const cache = await openOfflineCache();
    const items = [];
    for (const request of await cache.keys()) {
      const response = await cache.match(request);
      if (!response) continue;
      const metadata = response.headers.get('X-EC-Metadata');
      if (!metadata) throw new Error('Les informations d’un document hors ligne sont manquantes.');
      const saved = JSON.parse(decodeURIComponent(metadata));
      items.push({ ...saved.resource, savedAt: saved.savedAt });
    }
    return items.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  },

  async removeOffline(id) {
    const cache = await openOfflineCache();
    await cache.delete(offlineRequest(id));
  },

  async clearOffline() {
    await caches.delete(OFFLINE_CACHE);
  },

  async documentUrl(id, { offlineOnly = false } = {}) {
    const cache = await openOfflineCache();
    const cached = await cache.match(offlineRequest(id));
    if (cached) return URL.createObjectURL(await cached.blob());
    if (offlineOnly) throw new ApiError('Ce document n’est pas enregistré sur cet appareil.');
    return URL.createObjectURL(await this.pdfBlob(id));
  },

  async add(resource) {
    const form = new FormData();
    form.set('title', resource.titre);
    form.set('subject', resource.matiere);
    form.set('faculty', resource.filiere);
    form.set('level', resource.niveau);
    form.set('year', String(resource.annee));
    form.set('type', resource.type);
    form.set('file', resource.fichier);
    const { resource: created } = await apiRequest('/admin/resources', {
      method: 'POST',
      body: form
    });
    return mapResource(created);
  },

  async remove(id) {
    await apiRequest(`/admin/resources/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  },

  async hidden() {
    const resources = await this.all({ includeDeleted: true });
    return resources.filter(resource => resource.supprimeLe);
  },

  async restore(id) {
    await apiRequest(`/admin/resources/${encodeURIComponent(id)}/restore`, { method: 'POST' });
    return true;
  }
};

const Perso = {
  async favs() {
    const { items } = await apiRequest('/me/favorites');
    return items.map(item => item.id);
  },

  async toggleFav(id) {
    const favorites = await this.favs();
    const isFavorite = favorites.includes(id);
    await apiRequest(`/me/favorites/${encodeURIComponent(id)}`, {
      method: isFavorite ? 'DELETE' : 'PUT'
    });
    return !isFavorite;
  }
};
