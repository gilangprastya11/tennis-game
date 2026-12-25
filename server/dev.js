// Vite in middleware mode, so the page and the game socket share one port.
import { createServer } from 'vite';
import { createApp, banner } from './app.js';
const port = Number(process.env.PORT) || 3000;
let vite;
const app = createApp({ middleware: (req, res) => vite.middlewares(req, res) });
vite = await createServer({ server: { middlewareMode: true, hmr: { server: app.server } }, appType: 'spa' });
app.server.listen(port, () => banner(port));
