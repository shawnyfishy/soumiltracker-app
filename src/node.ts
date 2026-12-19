import type { IncomingMessage, ServerResponse } from 'node:http';

// Vercel's Node functions, and this PC's server, hand over Node's request and response. The app speaks the web's
// Request and Response, so this turns one into the other and back.

const FAULT = '{"error":"Something went wrong here. Try again in a minute."}';

async function bodyOf(req: IncomingMessage): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part as Buffer);
  return new Uint8Array(Buffer.concat(parts));
}

export function nodeHandler(answer: (req: Request) => Promise<Response>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      // Vercel ends HTTPS in front of the function and says so in X-Forwarded-Proto.
      const https = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https';
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) for (const v of [value ?? []].flat()) headers.append(name, v);
      const request = new Request(`${https ? 'https' : 'http'}://${req.headers.host}${req.url}`, { method: req.method, headers, body: await bodyOf(req) });
      const reply = await answer(request);
      res.statusCode = reply.status;
      reply.headers.forEach((v, k) => { if (k !== 'set-cookie') res.setHeader(k, v); });
      const cookies = reply.headers.getSetCookie();
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      res.end(Buffer.from(await reply.arrayBuffer()));
    } catch (e) {
      console.error(e);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'private, no-store');
      }
      res.end(FAULT);
    }
  };
}
