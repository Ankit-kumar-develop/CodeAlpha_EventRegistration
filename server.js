const { createApp } = require('./src/app');
const { openDatabase } = require('./src/config/database');
const { settings } = require('./src/config/settings');

function start() {
  const config = settings();
  const db = openDatabase(config.databasePath);
  const app = createApp(db, config);
  const server = app.listen(config.port, config.host, error => {
    if (error) {
      console.error('Unable to listen:', error.code);
      db.close();
      process.exitCode = 1;
      return;
    }
    console.log(`EventFlow listening on http://${config.host}:${config.port}`);
  });

  function shutdown() {
    server.close(() => db.close());
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

try {
  start();
} catch (error) {
  console.error('Cannot start EventFlow:', error.code || error.message);
  process.exitCode = 1;
}
