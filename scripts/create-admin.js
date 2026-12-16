const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { settings } = require('../src/config/settings');
const { openDatabase } = require('../src/config/database');
const { createFirstAdmin } = require('../src/services/accounts');
const { HttpError, check } = require('../src/utils/errors');

async function prompt() {
  check(process.stdin.isTTY && process.stdout.isTTY, 400, 'Use an interactive terminal.');
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (hidden) done();
      else process.stdout.write(chunk, encoding, done);
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  rl.once('SIGINT', () => rl.close());
  try {
    const name = await rl.question('Name: ');
    const email = await rl.question('Email: ');
    hidden = true;
    process.stdout.write('Password (12-128 characters, hidden): ');
    const password = await rl.question('');
    process.stdout.write('\nConfirm password: ');
    const confirmation = await rl.question('');
    check(password === confirmation, 400, 'Passwords do not match.');
    return { name, email, password };
  } finally {
    rl.close();
    process.stdout.write('\n');
  }
}

async function main() {
  const db = openDatabase(settings().databasePath);
  try {
    check(!db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get(),
      409, 'An administrator already exists.');
    const admin = await createFirstAdmin(db, await prompt());
    console.log('Administrator created with ID', admin.id);
  } finally {
    db.close();
  }
}

main().catch(error => {
  console.error(error instanceof HttpError ? error.message : 'Could not create administrator. Check database configuration.');
  process.exitCode = 1;
});
