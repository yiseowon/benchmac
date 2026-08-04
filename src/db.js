import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS benchmark_runs (
      run_id text PRIMARY KEY,
      schema_version integer NOT NULL CHECK (schema_version = 1),
      measured_at timestamptz NOT NULL,
      model_slug text NOT NULL,
      model_name text NOT NULL,
      repo text NOT NULL,
      quant text NOT NULL,
      params bigint NOT NULL CHECK (params > 0),
      model_bytes bigint NOT NULL CHECK (model_bytes > 0),
      context_limit integer NOT NULL CHECK (context_limit BETWEEN 512 AND 2000000),
      kv_bytes_per_token integer NOT NULL CHECK (kv_bytes_per_token BETWEEN 1024 AND 1048576),
      chip text NOT NULL,
      memory_gb integer NOT NULL CHECK (memory_gb BETWEEN 4 AND 1024),
      cpu_cores integer NOT NULL CHECK (cpu_cores BETWEEN 1 AND 512),
      gpu_cores integer NOT NULL CHECK (gpu_cores BETWEEN 1 AND 512),
      os_version text NOT NULL,
      prompt_tps real NOT NULL CHECK (prompt_tps > 0),
      generation_tps real NOT NULL CHECK (generation_tps > 0),
      prompt_stddev real NOT NULL CHECK (prompt_stddev >= 0),
      generation_stddev real NOT NULL CHECK (generation_stddev >= 0),
      strict_json boolean NOT NULL,
      task_correct boolean NOT NULL,
      raw jsonb NOT NULL,
      announced_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE benchmark_runs ADD COLUMN IF NOT EXISTS announced_at timestamptz;
    CREATE INDEX IF NOT EXISTS benchmark_model_latest ON benchmark_runs(model_slug, measured_at DESC);
    CREATE INDEX IF NOT EXISTS benchmark_hardware_latest ON benchmark_runs(chip, memory_gb, measured_at DESC);
  `);
}

export async function latestRuns(limit = 40) {
  const { rows } = await pool.query(`
    SELECT * FROM (
      SELECT DISTINCT ON (model_slug, chip, memory_gb) * FROM benchmark_runs
      ORDER BY model_slug, chip, memory_gb, measured_at DESC
    ) latest
    ORDER BY measured_at DESC LIMIT $1
  `, [limit]);
  return rows;
}
