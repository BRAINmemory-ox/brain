import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { logEvent } from '../core/logger.ts';

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  body: () => Promise<Record<string, unknown>>;
}

export type Handler = (ctx: Ctx) => Promise<void> | void;

interface Route {
  method: string;
  regex: RegExp;
  keys: string[];
  handler: Handler;
}

const MAX_BODY = 8 * 1024 * 1024;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.writableEnded) return;
  const text = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
  });
  res.end(text);
}

export function sendError(
  res: ServerResponse,
  status: number,
  message: string,
  type = 'invalid_request_error',
  code?: string,
): void {
  sendJson(res, status, { error: { message, type, code: code ?? null, param: null } });
}

function compile(path: string): { regex: RegExp; keys: string[] } {
  const keys: string[] = [];
  const parts = path
    .split('/')
    .filter(Boolean)
    .map((part) => {
      if (part === '*') {
        keys.push('rest');
        return '(.*)';
      }
      if (part.startsWith(':')) {
        keys.push(part.slice(1));
        return '([^/]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
  return { regex: new RegExp(`^/${parts.join('/')}/?$`), keys };
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY) throw new Error('body-too-large');
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    throw new Error('invalid-json');
  }
}

export type Authorize = (req: IncomingMessage, url: URL) => { ok: boolean; reason?: string };

export interface HttpAppOptions {
  allowedOrigins?: string[];
  allowedHosts?: string[];
  host?: string;
  port?: number;
}

function localAddresses(): string[] {
  const out: string[] = ['127.0.0.1', 'localhost', '::1', '[::1]'];
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (!net.internal) out.push(net.address.toLowerCase());
    }
  }
  return out;
}

function normalizeHost(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']');
    return end === -1 ? trimmed : trimmed.slice(0, end + 1);
  }
  const colon = trimmed.lastIndexOf(':');
  return colon > 0 && trimmed.indexOf(':') === colon ? trimmed.slice(0, colon) : trimmed;
}

/** Minimal HTTP server: pattern router, JSON, SSE and static files. */
export class HttpApp {
  private routes: Route[] = [];
  private staticDir: string;
  private authorize: Authorize;
  private allowedOrigins: Set<string>;
  private allowedHosts: Set<string>;
  private selfOrigins: Set<string>;

  constructor(staticDir: string, authorize?: Authorize, options: HttpAppOptions = {}) {
    this.staticDir = staticDir;
    this.authorize = authorize ?? (() => ({ ok: true }));
    this.allowedOrigins = new Set((options.allowedOrigins ?? []).map((o) => o.toLowerCase()));
    const port = options.port ?? 8787;
    this.selfOrigins = new Set([
      `http://127.0.0.1:${port}`,
      `http://localhost:${port}`,
      `http://[::1]:${port}`,
    ]);
    const hosts = new Set([...localAddresses(), ...(options.allowedHosts ?? []).map((h) => h.toLowerCase())]);
    if (options.host) hosts.add(options.host.toLowerCase());
    this.allowedHosts = hosts;
  }

  add(method: string, path: string, handler: Handler): void {
    const { regex, keys } = compile(path);
    this.routes.push({ method: method.toUpperCase(), regex, keys, handler });
  }

  get(path: string, handler: Handler): void {
    this.add('GET', path, handler);
  }

  post(path: string, handler: Handler): void {
    this.add('POST', path, handler);
  }

  del(path: string, handler: Handler): void {
    this.add('DELETE', path, handler);
  }

  listen(host: string, port: number, retries = 5): Promise<Server> {
    const server = createServer((req, res) => {
      void this.dispatch(req, res);
    });
    return new Promise((done, fail) => {
      const attempt = (left: number) => {
        const onError = (err: NodeJS.ErrnoException) => {
          server.off('error', onError);
          if (err.code === 'EADDRINUSE' && left > 0) {
            console.log(
              `  [BRAIN] Port ${port} in use or being released. Retrying in 1.5s (${left} attempts left)...`,
            );
            setTimeout(() => attempt(left - 1), 1500);
          } else {
            fail(err);
          }
        };
        server.once('error', onError);
        server.listen(port, host, () => {
          server.off('error', onError);
          done(server);
        });
      };
      attempt(retries);
    });
  }

  /**
   * CORS: the origin is reflected only if it is explicitly allowed or if it is
   * the dashboard itself. Any other website receives the response without CORS
   * headers, so the browser cannot read it.
   */
  private originAllowed(origin: string): boolean {
    const value = origin.toLowerCase();
    return this.allowedOrigins.has(value) || this.selfOrigins.has(value);
  }

  /** Anti DNS-rebinding: the Host header must point to this machine. */
  private hostAllowed(hostHeader: string | undefined): boolean {
    if (!hostHeader) return false;
    return this.allowedHosts.has(normalizeHost(hostHeader));
  }

  private async dispatch(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-request-id', `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

    const host = req.headers.host;
    if (!this.hostAllowed(host)) {
      sendJson(res, 403, {
        error: {
          message: `Host not allowed: ${host ?? '(no Host header)'}. Use 127.0.0.1, localhost or declare the host in BRAIN_ALLOWED_HOSTS.`,
          type: 'invalid_request_error',
          code: 'host_not_allowed',
          param: null,
        },
      });
      return;
    }

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const corsOk = origin !== '' && this.originAllowed(origin);
    if (corsOk) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
      res.setHeader(
        'access-control-allow-headers',
        'authorization, content-type, x-requested-with, x-api-key, anthropic-version',
      );
      res.setHeader('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader(
        'access-control-expose-headers',
        'x-brain-model, x-brain-provider, x-brain-virtual-model, x-brain-fallback, x-brain-cache, x-brain-attempts, x-request-id',
      );
    }

    if (req.method === 'OPTIONS') {
      if (origin && !corsOk) {
        res.writeHead(403);
        res.end();
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = (req.method ?? 'GET').toUpperCase();
    const startedAt = Date.now();
    res.once('finish', () => {
      if (!url.pathname.startsWith('/v1') && !url.pathname.startsWith('/api')) return;
      logEvent(
        'request',
        {
          method,
          path: url.pathname,
          status: res.statusCode,
          ms: Date.now() - startedAt,
          ip: req.socket.remoteAddress ?? null,
          model: res.getHeader('x-brain-model') ?? null,
          provider: res.getHeader('x-brain-provider') ?? null,
          truncated: res.getHeader('x-brain-truncated') ?? null,
        },
        res.statusCode >= 500 ? 'error' : 'info',
      );
    });

    const verdict = this.authorize(req, url);
    if (!verdict.ok) {
      sendJson(res, 401, {
        type: 'error',
        error: {
          type: 'authentication_error',
          message: verdict.reason ?? 'Missing BRAIN token',
          code: 'unauthorized',
        },
      });
      return;
    }

    for (const route of this.routes) {
      if (route.method !== method) continue;
      const match = route.regex.exec(url.pathname);
      if (!match) continue;
      const params: Record<string, string> = {};
      route.keys.forEach((key, index) => {
        const raw = match[index + 1] ?? '';
        try {
          params[key] = decodeURIComponent(raw);
        } catch {
          params[key] = raw;
        }
      });
      const ctx: Ctx = { req, res, url, params, body: () => readJson(req) };
      try {
        await route.handler(ctx);
      } catch (error) {
        if (res.writableEnded) return;
        const message = error instanceof Error ? error.message : 'internal error';
        if (message === 'invalid-json') {
          sendError(res, 400, 'Invalid JSON in request body');
        } else if (message === 'body-too-large') {
          sendError(res, 413, 'Request body too large');
        } else {
          sendError(res, 500, message, 'server_error');
        }
      }
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      const served = await this.serveStatic(res, url.pathname);
      if (served) return;
    }

    sendError(res, 404, `Route not found: ${method} ${url.pathname}`, 'not_found', 'route_not_found');
  }

  /** Reads an asset embedded in the single binary (Node SEA), if it exists. */
  private seaAsset(relative: string): Buffer | null {
    try {
      const sea = (
        process as unknown as {
          getBuiltinModule?: (id: string) => {
            isSea?: () => boolean;
            getRawAsset?: (key: string) => ArrayBuffer;
          } | undefined;
        }
      ).getBuiltinModule?.('node:sea');
      if (!sea?.isSea?.() || typeof sea.getRawAsset !== 'function') return null;
      return Buffer.from(sea.getRawAsset(`static/${relative}`));
    } catch {
      return null;
    }
  }

  private async serveStatic(res: ServerResponse, pathname: string): Promise<boolean> {
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = resolve(this.staticDir, relative);
    if (target !== this.staticDir && !target.startsWith(this.staticDir + sep)) return false;

    const type = MIME[extname(target).toLowerCase()] ?? 'application/octet-stream';
    const headers = { 'content-type': type, 'cache-control': 'no-store' };

    try {
      const data = await readFile(target);
      res.writeHead(200, headers);
      res.end(data);
      return true;
    } catch {
      const embedded = this.seaAsset(relative);
      if (!embedded) return false;
      res.writeHead(200, headers);
      res.end(embedded);
      return true;
    }
  }
}
