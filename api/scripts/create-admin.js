import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { pool } from '../lib/db.js';
import { promptLine, promptSecret } from '../lib/prompts.js';
import { normalizeEmail } from '../lib/security.js';

try {
  const email = normalizeEmail(process.argv[2] ?? await promptLine('E-mail admin : '));
  const password = await promptSecret('Mot de passe (12 caractères minimum) : ');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Adresse e-mail invalide.');
  if (password.length < 12) throw new Error('Le mot de passe doit contenir au moins 12 caractères.');

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  try {
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, faculty, level, role)
       VALUES ($1, 'Administrateur', $2, $3, '-', NULL, 'admin')`,
      [randomUUID(), email, passwordHash]
    );
  } catch (error) {
    if (error.code === '23505') {
      throw new Error('Cet e-mail existe déjà. Aucun compte existant n’a été promu.');
    }
    throw error;
  }
  console.log(`Compte administrateur créé: ${email}`);
} finally {
  await pool.end();
}
