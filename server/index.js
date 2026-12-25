import { createApp, banner } from './app.js';
const port = Number(process.env.PORT) || 3000;
const app = createApp();
app.server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try: PORT=3001 npm start` : e);
  process.exit(1);
});
app.server.listen(port, () => banner(port));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close().then(() => process.exit(0)));
