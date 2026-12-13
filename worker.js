import { Hono } from 'hono';

const app = new Hono();

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    app: 'CROWVERSE',
    database: Boolean(c.env.DB)
  });
});

app.get('/api/me', (c) => {
  return c.json({
    authenticated: false,
    message: 'Telegram authentication will be connected next'
  });
});

app.get('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
