import { hasSeededDefect } from './defects.js';

/** @typedef {import('../shared/contracts.ts').Presentation} Presentation */
/** @typedef {import('../shared/contracts.ts').PresentationSummary} PresentationSummary */
/** @typedef {import('../shared/contracts.ts').UpdatePresentationRequest} UpdatePresentationRequest */
/** @typedef {import('../shared/contracts.ts').Template} Template */
/** @typedef {import('../shared/contracts.ts').GenerateResponse} GenerateResponse */
/** @typedef {import('../shared/contracts.ts').ThemeId} ThemeId */
/** @typedef {import('../shared/contracts.ts').ApiError} ApiError */

const workspace = location.pathname.split('/')[2] ?? 'demo';
const base = `/api/workspaces/${workspace}`;

export const dashboardPath = `/w/${workspace}`;

/** @param {string} id */
export const editorPath = (id) => `/w/${workspace}/p/${id}`;

/** An error whose message is safe to show to the user. */
export class RequestError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 * @returns {Promise<unknown>}
 */
async function request(method, path, body) {
  /** @type {Response} */
  let response;
  try {
    response = await fetch(path, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new RequestError(
      'NETWORK',
      'The server could not be reached. Check your connection and try again.',
    );
  }
  if (response.status === 204) return undefined;
  /** @type {unknown} */
  const payload = await response.json().catch(() => undefined);
  if (!response.ok) {
    const details = /** @type {Partial<ApiError> | undefined} */ (payload)?.error;
    throw new RequestError(
      details?.code ?? 'UNKNOWN',
      details?.message ?? 'The server returned an unexpected error. Try again.',
    );
  }
  return payload;
}

/**
 * Checks data from the server before the editor uses it.
 * @param {unknown} data
 * @returns {data is Presentation}
 */
function isPresentation(data) {
  const { id, name, theme, revision, slides } = /** @type {Record<string, unknown>} */ (data ?? {});
  return (
    [id, name, theme].every((value) => typeof value === 'string') &&
    Number.isInteger(revision) &&
    Array.isArray(slides) &&
    slides.every((/** @type {unknown} */ slide) => {
      const fields = /** @type {Record<string, unknown>} */ (slide ?? {});
      return ['id', 'title', 'body', 'layout', 'align'].every(
        (field) => typeof fields[field] === 'string',
      );
    })
  );
}

/** @returns {Promise<PresentationSummary[]>} */
export const listPresentations = () =>
  /** @type {Promise<PresentationSummary[]>} */ (request('GET', `${base}/presentations`));

/**
 * @param {{ name: string, theme: ThemeId }} input
 * @returns {Promise<Presentation>}
 */
export const createPresentation = (input) =>
  /** @type {Promise<Presentation>} */ (request('POST', `${base}/presentations`, input));

/**
 * @param {string} id
 * @returns {Promise<Presentation>}
 */
export async function getPresentation(id) {
  const data = await request('GET', `${base}/presentations/${id}`);
  if (isPresentation(data)) return data;
  if (hasSeededDefect('invalid-data-accepted')) {
    return { .../** @type {Presentation} */ (data), slides: [] };
  }
  throw new RequestError(
    'INVALID_DATA',
    'This presentation contains data that Deckwright cannot read. Nothing has been changed.',
  );
}

/**
 * @param {string} id
 * @param {UpdatePresentationRequest} input
 * @returns {Promise<Presentation>}
 */
export const savePresentation = (id, input) =>
  /** @type {Promise<Presentation>} */ (request('PUT', `${base}/presentations/${id}`, input));

/** @param {string} id */
export const deletePresentation = (id) => request('DELETE', `${base}/presentations/${id}`);

/** @returns {Promise<Template[]>} */
export const listTemplates = () =>
  /** @type {Promise<Template[]>} */ (request('GET', '/api/templates'));

/**
 * @param {{ topic: string, slideCount: number }} input
 * @returns {Promise<GenerateResponse>}
 */
export const generateSlides = (input) =>
  /** @type {Promise<GenerateResponse>} */ (request('POST', `${base}/generate`, input));
