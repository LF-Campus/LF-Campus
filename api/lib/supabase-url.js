const passwordPlaceholderPattern = /\[YOUR-(?:DATABASE-)?PASSWORD\]/g;

export function hasSupabasePasswordPlaceholder(value) {
  return /\[YOUR-(?:DATABASE-)?PASSWORD\]/.test(String(value ?? ''));
}

export function createSupabaseDatabaseUrl(template, password = '') {
  const value = String(template ?? '').trim();
  const placeholders = value.match(passwordPlaceholderPattern) ?? [];
  if (placeholders.length > 1) {
    throw new Error('L’URI contient plusieurs placeholders de mot de passe.');
  }
  if (placeholders.length === 1 && (!password || /[\r\n]/.test(password))) {
    throw new Error('Le mot de passe de base est vide ou invalide.');
  }

  let url;
  try {
    if (placeholders.length === 1) {
      url = new URL(value.replace(placeholders[0], encodeURIComponent(password)));
    } else {
      url = new URL(value);
    }
  } catch {
    throw new Error('URI Supabase invalide. Copiez l’URI Session pooler au format URI.');
  }

  let decodedPassword;
  try {
    decodedPassword = decodeURIComponent(url.password);
  } catch {
    throw new Error('Le mot de passe dans l’URI est mal encodé. Utilisez l’URI générée par Supabase.');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname.endsWith('.pooler.supabase.com') ||
      url.port !== '5432' ||
      !url.password ||
      !decodeURIComponent(url.username).startsWith('postgres.') ||
      url.pathname !== '/postgres') {
    throw new Error('Cette URI ne semble pas être l’URI Session pooler Supabase attendue.');
  }
  if (/YOUR-(?:DATABASE-)?PASSWORD/i.test(decodedPassword)) {
    throw new Error('Remplacez le placeholder par le mot de passe Database de Supabase.');
  }
  if (url.searchParams.has('sslmode') &&
      !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode'))) {
    throw new Error('La connexion PostgreSQL doit utiliser TLS (sslmode=require).');
  }
  if (!url.searchParams.has('sslmode')) url.searchParams.set('sslmode', 'require');
  return url.toString();
}
