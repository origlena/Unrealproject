import type { Request, Response } from 'express';

type ExpressHandler = (req: Request, res: Response) => unknown;

let cachedApp: ExpressHandler | null = null;

export default async function handler(req: Request, res: Response) {
  try {
    if (!cachedApp) {
      const serverModule = await import('../server.js');
      const resolved =
        serverModule.default ||
        serverModule.app ||
        (typeof serverModule.createApp === 'function' ? serverModule.createApp() : null);

      if (typeof resolved !== 'function') {
        throw new Error('Server module did not export a callable Express app.');
      }

      cachedApp = resolved;
    }

    return cachedApp(req, res);
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error(String(err));
    console.error('[Vercel API Fatal Error]', error.stack || error.message);

    if (!res.headersSent) {
      return res.status(500).json({
        ok: false,
        error: error.message || 'Serverless function invocation failed.',
      });
    }
  }
}
