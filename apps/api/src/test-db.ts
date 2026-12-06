import "dotenv/config";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const result = await pool.query("SELECT now() AS time, current_database() AS db");
console.log(result.rows[0]);
await pool.end();