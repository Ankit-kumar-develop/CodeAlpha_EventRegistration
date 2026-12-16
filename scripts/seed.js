const { settings } = require('../src/config/settings');
const { openDatabase, transaction } = require('../src/config/database');
const { createEvent } = require('../src/services/events');

const samples = [
  ['hackathon', 'Campus Hack Night', 'Hackathon', 'Build a tool for campus life in teams.', 'Innovation Lab', 80, 7, 12],
  ['seminar', 'Careers in Research', 'Seminar', 'Meet faculty and discuss research internships.', 'Hall A', 100, 10, 2],
  ['workshop', 'APIs with Node.js', 'Workshop', 'Build and test an HTTP API in pairs.', 'Computer Lab', 30, 14, 3],
  ['cultural', 'Springboard Open Mic', 'Cultural', 'An evening of student music, poetry and storytelling.', 'Amphitheatre', 150, 21, 3],
];

function seed(db) {
  const today = new Date();
  return transaction(db, () => {
    let added = 0;
    for (const [key, title, category, description, venue, capacity, days, hours] of samples) {
      const start = new Date(today);
      start.setDate(start.getDate() + days);
      start.setHours(key === 'cultural' ? 17 : 10, 0, 0, 0);
      const event = createEvent(db, {
        title, description, category, venue, capacity,
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + hours * 3600000).toISOString(),
      }, null, key);
      if (event) added++;
    }
    return added;
  });
}

function main() {
  const db = openDatabase(settings().databasePath);
  try {
    console.log('Campus events added:', seed(db));
  } finally {
    db.close();
  }
}

if (require.main === module) main();
module.exports = { seed };
