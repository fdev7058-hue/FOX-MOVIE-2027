import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';
const app = createApp();

const server = app.listen(port, host, () => {
  console.log(`FOX MOVIE listening on http://${host}:${port}`);
});

function shutdown(signal) {
  console.log(`${signal} received, closing FOX MOVIE server`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
