require('dotenv').config();

const databaseUrl = process.env.DATABASE_URL;

function createConfig() {
  if (databaseUrl) {
    return {
      use_env_variable: 'DATABASE_URL',
      dialect: 'postgres',
      logging: false,
    };
  }

  return {
    database: process.env.PGDATABASE || 'crosswords_db',
    username: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    dialect: 'postgres',
    logging: false,
  };
}

module.exports = {
  development: createConfig(),
  test: createConfig(),
  production: createConfig(),
};
