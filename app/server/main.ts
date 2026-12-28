import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { HttpError, notFound } from './errors.ts';
import { generateSlides } from './generation.ts';
import { FileStore, type PresentationStore } from './store.ts';
import { TEMPLATES } from './templates.ts';
import {
  parseTestSettings,
  TestSettingsRegistry,
  withSeededDefects,
  type TestSettings,
} from './test-support.ts';
import { parseCreate, parseGenerate, parseUpdate } from './validation.ts';

const HOST = '127.0.0.1';
const PORT = Number(process.env['PORT'] ?? 4310);
const DATA_DIR = path.resolve(
  import.meta.dirname,
  '../..',
  process.env['DECKWRIGHT_DATA_DIR'] ?? '.data/local',
);
const TEST_SUPPORT = process.env['DECKWRIGHT_TEST_SUPPORT'] === '1';
const GENERATION_TIMEOUT_MS = Number(process.env['GENERATION_TIMEOUT_MS'] ?? 8000);
const GENERATION_LATENCY_MS = Number(process.env['GENERATION_LATENCY_MS'] ?? 700);
const MAX_BODY_BYTES = 1_000_000;

const CLIENT_DIR = path.join(import.meta.dirname, '..', 'client');
const WORKSPACE = '(?<workspace>[a-z0-9-]{1,64})';
const ID = '(?<id>[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})';

const testSettings = new TestSettingsRegistry();
const fileStore = new FileStore(DATA_DIR);
const store: PresentationStore = TEST_SUPPORT
  ? withSeededDefects(fileStore, testSettings)
  : fileStore;

const settingsFor = (workspace: string): TestSettings =>
  TEST_SUPPORT ? testSettings.get(workspace) : {};

interface Result {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

interface Route {
  method: string;
  pattern: RegExp;
  handle: (params: Record<string, string>, request: IncomingMessage) => Promise<Result> | Result;
}

const route = (method: string, pattern: string, handle: Route['handle']): Route => ({
  method,
  pattern: new RegExp(`^${pattern}$`),
  handle,
});

const apiRoutes: Route[] = [
  route('GET', '/api/health', () => ({ status: 200, body: { status: 'ok' } })),

  route('GET', '/api/templates', () => ({ status: 200, body: TEMPLATES })),

  route('GET', `/api/workspaces/${WORKSPACE}/presentations`, async ({ workspace = '' }) => ({
    status: 200,
    body: await store.list(workspace),
  })),

  route(
    'POST',
    `/api/workspaces/${WORKSPACE}/presentations`,
    async ({ workspace = '' }, request) => {
      const created = await store.create(workspace, parseCreate(await readJson(request)));
      return {
        status: 201,
        body: created,
        headers: { Location: `/api/workspaces/${workspace}/presentations/${created.id}` },
      };
    },
  ),

  route(
    'GET',
    `/api/workspaces/${WORKSPACE}/presentations/${ID}`,
    async ({ workspace = '', id = '' }) => ({ status: 200, body: await store.get(workspace, id) }),
  ),

  route(
    'PUT',
    `/api/workspaces/${WORKSPACE}/presentations/${ID}`,
    async ({ workspace = '', id = '' }, request) => ({
      status: 200,
      body: await store.update(workspace, id, parseUpdate(await readJson(request))),
    }),
  ),

  route(
    'DELETE',
    `/api/workspaces/${WORKSPACE}/presentations/${ID}`,
    async ({ workspace = '', id = '' }) => {
      await store.remove(workspace, id);
      return { status: 204 };
    },
  ),

  route('POST', `/api/workspaces/${WORKSPACE}/generate`, async ({ workspace = '' }, request) => {
    const input = parseGenerate(await readJson(request));
    const { defect, generation } = settingsFor(workspace);
    try {
      const slides = await generateSlides(input, {
        timeoutMs: GENERATION_TIMEOUT_MS,
        latencyMs: GENERATION_LATENCY_MS,
        scenario: generation,
      });
      return { status: 200, body: { slides } };
    } catch (error) {
      if (defect === 'generation-false-success') return { status: 200, body: { slides: [] } };
      throw error;
    }
  }),
];

const testSupportRoutes: Route[] = [
  route('PUT', `/api/test-support/workspaces/${WORKSPACE}`, async ({ workspace = '' }, request) => {
    testSettings.set(workspace, parseTestSettings(await readJson(request)));
    return { status: 204 };
  }),

  route('DELETE', `/api/test-support/workspaces/${WORKSPACE}`, async ({ workspace = '' }) => {
    testSettings.delete(workspace);
    await store.removeWorkspace(workspace);
    return { status: 204 };
  }),
];

const routes = TEST_SUPPORT ? [...apiRoutes, ...testSupportRoutes] : apiRoutes;

async function readJson(request: IncomingMessage): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Send the request body as application/json.',
    );
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'BODY_TOO_LARGE', 'The request body is too large.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
  }
}

async function handleApi(request: IncomingMessage, pathname: string): Promise<Result> {
  const matching = routes.filter(({ pattern }) => pattern.test(pathname));
  if (matching.length === 0) throw notFound('This address');
  const match = matching.find(({ method }) => method === request.method);
  if (!match) {
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', `${request.method} is not supported here.`);
  }
  return match.handle(match.pattern.exec(pathname)?.groups ?? {}, request);
}

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

async function handlePage(pathname: string): Promise<{ type: string; body: string } | undefined> {
  const asset = /^\/assets\/([a-z-]+(\.[a-z]+))$/.exec(pathname);
  if (asset?.[1] && asset[2]) {
    const type = CONTENT_TYPES[asset[2]];
    if (!type) return undefined;
    try {
      return { type, body: await readFile(path.join(CLIENT_DIR, asset[1]), 'utf8') };
    } catch {
      return undefined;
    }
  }
  const page = new RegExp(`^/w/${WORKSPACE}(?:/p/${ID})?$`).exec(pathname);
  if (!page) return undefined;
  const html = await readFile(path.join(CLIENT_DIR, 'index.html'), 'utf8');
  const { defect } = settingsFor(page.groups?.['workspace'] ?? '');
  const seeded = defect ? `<meta name="deckwright-seeded-defect" content="${defect}" />` : '';
  return { type: 'text/html; charset=utf-8', body: html.replace('<!-- test-support -->', seeded) };
}

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

async function respond(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const { pathname } = new URL(request.url ?? '/', `http://${HOST}`);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);

  if (pathname.startsWith('/api/')) {
    response.setHeader('Cache-Control', 'no-store');
    let result: Result;
    try {
      result = await handleApi(request, pathname);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      const known =
        error instanceof HttpError
          ? error
          : new HttpError(500, 'INTERNAL', 'Something went wrong on the server.');
      result = {
        status: known.status,
        body: { error: { code: known.code, message: known.message } },
      };
    }
    response.writeHead(result.status, {
      ...(result.body === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
      ...result.headers,
    });
    response.end(result.body === undefined ? undefined : JSON.stringify(result.body));
    return;
  }

  if (pathname === '/') {
    response.writeHead(302, { Location: '/w/demo' }).end();
    return;
  }
  const page = await handlePage(pathname);
  response.setHeader('Cache-Control', 'no-cache');
  response
    .writeHead(page ? 200 : 404, { 'Content-Type': page?.type ?? 'text/plain; charset=utf-8' })
    .end(page?.body ?? 'Not found');
}

createServer((request, response) => {
  respond(request, response).catch((error: unknown) => {
    console.error(error);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
}).listen(PORT, HOST, () => {
  console.log(`Deckwright demo is running at http://${HOST}:${PORT}/`);
  if (TEST_SUPPORT) console.log('Test support is ON: seeded defects can be enabled per workspace.');
});
