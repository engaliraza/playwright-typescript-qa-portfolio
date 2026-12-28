import type { APIRequestContext, APIResponse } from '@playwright/test';
import type {
  CreatePresentationRequest,
  GenerateRequest,
  Presentation,
  UpdatePresentationRequest,
} from '../../app/shared/contracts.ts';

/**
 * A thin HTTP client for one workspace.
 *
 * Methods return the raw response so that each test asserts the status itself. Only the `seed`
 * helper hides the response, because a failure there is a broken precondition and not a finding.
 */
export class DeckwrightApi {
  readonly #request: APIRequestContext;
  readonly #base: string;

  constructor(request: APIRequestContext, workspaceId: string) {
    this.#request = request;
    this.#base = `/api/workspaces/${workspaceId}`;
  }

  list(): Promise<APIResponse> {
    return this.#request.get(`${this.#base}/presentations`);
  }

  create(input: CreatePresentationRequest): Promise<APIResponse> {
    return this.#request.post(`${this.#base}/presentations`, { data: input });
  }

  get(id: string): Promise<APIResponse> {
    return this.#request.get(`${this.#base}/presentations/${id}`);
  }

  update(id: string, input: UpdatePresentationRequest): Promise<APIResponse> {
    return this.#request.put(`${this.#base}/presentations/${id}`, { data: input });
  }

  remove(id: string): Promise<APIResponse> {
    return this.#request.delete(`${this.#base}/presentations/${id}`);
  }

  generate(input: GenerateRequest): Promise<APIResponse> {
    return this.#request.post(`${this.#base}/generate`, { data: input });
  }

  /** Creates a presentation as a precondition and throws if the setup itself fails. */
  async seed(
    input: CreatePresentationRequest & Partial<Pick<Presentation, 'slides'>>,
  ): Promise<Presentation> {
    const { slides, ...details } = input;
    const created = await this.create(details);
    if (!created.ok()) throw new Error(`Test setup failed: ${created.status()} on create.`);
    const presentation = (await created.json()) as Presentation;
    if (!slides) return presentation;

    const { name, theme, revision } = presentation;
    const updated = await this.update(presentation.id, { name, theme, revision, slides });
    if (!updated.ok()) throw new Error(`Test setup failed: ${updated.status()} on update.`);
    return (await updated.json()) as Presentation;
  }
}
