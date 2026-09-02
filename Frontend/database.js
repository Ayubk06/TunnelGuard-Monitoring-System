// database.js
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./tunnel-data.db');

// Create table
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS sensor_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    temperature REAL,
    gas INTEGER,
    water_level INTEGER,
    zone TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

// Save data
function saveData(data) {
  db.run(
    `INSERT INTO sensor_data (temperature, gas, water_level, zone) VALUES (?, ?, ?, ?)`,
    [data.temperature, data.gas, data.water_level, data.zone || 'Tunnel A'],
    (err) => { if (err) console.log('DB Error:', err); }
  );
}

// Get historical data
function getHistory(hours = 24, callback) {
  db.all(
    `SELECT * FROM sensor_data 
     WHERE timestamp > datetime('now', ?) 
     ORDER BY timestamp DESC`,
    [`-${hours} hours`],
    callback
  );
}

module.exports = { saveData, getHistory };