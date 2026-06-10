const pg = require('pg');

const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || (process.env.PGUSER || 'postgres'),
  password: process.env.DB_PASSWORD || (process.env.PGPASSWORD || ''),
  database: process.env.DB_NAME || (process.env.PGDATABASE || 'abbo'),
  port: parseInt(process.env.DB_PORT || (process.env.PGPORT || '5432'), 10),
  max: 5,
});

function mapPlaceholders(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => {
    idx += 1;
    return `$${idx}`;
  });
}

async function query(sql, params = []) {
  const client = await pool.connect();
  try {
    const trimmed = sql.trim();
    let useReturning = false;
    if (/^INSERT\s+/i.test(trimmed) && !/RETURNING\s+/i.test(trimmed)) {
      sql = `${sql} RETURNING id`;
      useReturning = true;
    }

    const mappedSql = mapPlaceholders(sql);
    const res = await client.query(mappedSql, params);

    if (useReturning) {
      return { insertId: res.rows[0] ? res.rows[0].id : undefined };
    }

    if (/^SELECT\s+/i.test(trimmed)) {
      return res.rows;
    }

    return res;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query,
};
