import { Pool } from 'pg';

// Единый пул connections: явные параметры
const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '5433', 10),
  user: process.env.DB_USER || 'aimaster',
  password: process.env.DB_PASSWORD || 'aimaster',
  database: process.env.DB_NAME || 'aimaster',
  max: 5,
};

console.log('DB Config:', {
  host: dbConfig.host,
  port: dbConfig.port,
  user: dbConfig.user,
  database: dbConfig.database,
  password_preview: dbConfig.password ? dbConfig.password.slice(0,3) + '...(len ' + dbConfig.password.length + ')' : 'EMPTY',
});

export const db = new Pool(dbConfig);

export async function query(text: string, params?: any[]) {
  return db.query(text, params);
}
