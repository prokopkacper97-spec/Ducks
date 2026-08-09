const fs = require('fs');
const path = require('path');

const JSON_FILE = path.join(__dirname, 'ducks.json');

function createJsonStore() {
  let ducks = [];
  try {
    ducks = JSON.parse(fs.readFileSync(JSON_FILE, 'utf8'));
  } catch {
    ducks = [];
  }

  function save() {
    fs.writeFile(JSON_FILE, JSON.stringify(ducks), () => {});
  }

  return {
    async init() {},
    async getDucks() {
      return ducks;
    },
    async addDuck(duck) {
      ducks.push(duck);
      if (ducks.length > 200) ducks = ducks.slice(ducks.length - 200);
      save();
    },
  };
}

function createPostgresStore(connectionString) {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  return {
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ducks (
          id TEXT PRIMARY KEY,
          image TEXT NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL
        )
      `);
    },
    async getDucks() {
      const { rows } = await pool.query(
        'SELECT id, image, name, created_at AS "createdAt" FROM ducks ORDER BY created_at ASC'
      );
      return rows;
    },
    async addDuck(duck) {
      await pool.query(
        'INSERT INTO ducks (id, image, name, created_at) VALUES ($1, $2, $3, $4)',
        [duck.id, duck.image, duck.name, duck.createdAt]
      );
      await pool.query(`
        DELETE FROM ducks WHERE id IN (
          SELECT id FROM ducks ORDER BY created_at DESC OFFSET 200
        )
      `);
    },
  };
}

module.exports = process.env.DATABASE_URL
  ? createPostgresStore(process.env.DATABASE_URL)
  : createJsonStore();
