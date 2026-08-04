import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS quotes (
      id uuid PRIMARY KEY, email text NOT NULL, project text NOT NULL,
      client text NOT NULL DEFAULT '', brief text NOT NULL, budget integer NOT NULL DEFAULT 0,
      paid boolean NOT NULL DEFAULT false, stripe_session text UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS posts (
      slug text PRIMARY KEY, title text NOT NULL, body text NOT NULL,
      source_url text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
}
