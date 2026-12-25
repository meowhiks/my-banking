import pg from 'pg';

const client = new pg.Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'root',
    database: 'postgres',
});

await client.connect();
const existing = await client.query(
    `SELECT 1 FROM pg_database WHERE datname = 'banking'`
);
if (existing.rowCount === 0) {
    await client.query('CREATE DATABASE banking');
    console.log('created database banking');
} else {
    console.log('database banking already exists');
}
await client.end();
