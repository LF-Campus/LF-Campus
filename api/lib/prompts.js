import { createInterface, emitKeypressEvents } from 'node:readline';

export function promptLine(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return Promise.reject(new Error('Cette commande doit être lancée dans un terminal interactif.'));
  }
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => readline.question(prompt, value => {
    readline.close();
    resolve(value.trim());
  }));
}

export function promptSecret(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('Cette commande doit être lancée dans un terminal interactif.'));
      return;
    }

    let value = '';
    let finished = false;
    const previousRawMode = process.stdin.isRaw;
    const cleanup = () => {
      process.stdin.off('keypress', onKey);
      process.stdin.setRawMode(previousRawMode);
      process.stdin.pause();
    };
    const finish = (error, result) => {
      if (finished) return;
      finished = true;
      cleanup();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(result);
    };
    const onKey = (chunk, key = {}) => {
      if (key.ctrl && key.name === 'c') {
        finish(new Error('Saisie annulée.'));
      } else if (key.name === 'return' || key.name === 'enter') {
        finish(null, value);
      } else if (key.name === 'backspace') {
        value = value.slice(0, -1);
      } else if (!key.ctrl && !key.meta) {
        value += chunk.toString();
      }
    };

    emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('keypress', onKey);
    process.stdout.write(prompt);
  });
}
