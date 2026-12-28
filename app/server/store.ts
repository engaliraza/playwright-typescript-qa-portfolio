import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  CreatePresentationRequest,
  Presentation,
  PresentationSummary,
  UpdatePresentationRequest,
} from '../shared/contracts.ts';
import { HttpError, notFound } from './errors.ts';

export interface PresentationStore {
  list(workspace: string): Promise<PresentationSummary[]>;
  get(workspace: string, id: string): Promise<Presentation>;
  create(workspace: string, input: Required<CreatePresentationRequest>): Promise<Presentation>;
  update(workspace: string, id: string, input: UpdatePresentationRequest): Promise<Presentation>;
  remove(workspace: string, id: string): Promise<void>;
  removeWorkspace(workspace: string): Promise<void>;
}

const isMissing = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Stores each presentation as one JSON file: <root>/<workspace>/<id>.json.
 *
 * Workspace names and ids are validated by the router before they reach this class, so they are
 * safe to use as path segments.
 */
export class FileStore implements PresentationStore {
  readonly #root: string;
  /** Tail of the pending work per workspace, so a read never overlaps a write. */
  readonly #queues = new Map<string, Promise<unknown>>();

  constructor(root: string) {
    this.#root = root;
  }

  list(workspace: string): Promise<PresentationSummary[]> {
    return this.#serialize(workspace, async () => {
      const files = await this.#files(workspace);
      const all = await Promise.all(
        files.map((file) => this.#read(workspace, path.parse(file).name)),
      );
      return all
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(({ id, name, theme, slides, updatedAt }) => ({
          id,
          name,
          theme,
          slideCount: slides.length,
          updatedAt,
        }));
    });
  }

  get(workspace: string, id: string): Promise<Presentation> {
    return this.#serialize(workspace, () => this.#read(workspace, id));
  }

  create(workspace: string, input: Required<CreatePresentationRequest>): Promise<Presentation> {
    return this.#serialize(workspace, async () => {
      const now = new Date().toISOString();
      const presentation: Presentation = {
        id: randomUUID(),
        ...input,
        slides: [],
        revision: 1,
        createdAt: now,
        updatedAt: now,
      };
      await this.#write(workspace, presentation);
      return presentation;
    });
  }

  update(workspace: string, id: string, input: UpdatePresentationRequest): Promise<Presentation> {
    return this.#serialize(workspace, async () => {
      const current = await this.#read(workspace, id);
      if (input.revision !== current.revision) {
        throw new HttpError(
          409,
          'STALE_REVISION',
          'This presentation was changed elsewhere. Copy your edits, then reopen it to get the latest version.',
        );
      }
      const updated: Presentation = {
        ...current,
        ...input,
        revision: current.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      await this.#write(workspace, updated);
      return updated;
    });
  }

  remove(workspace: string, id: string): Promise<void> {
    return this.#serialize(workspace, async () => {
      try {
        await rm(this.#path(workspace, id));
      } catch (error) {
        throw isMissing(error) ? notFound('Presentation') : error;
      }
    });
  }

  removeWorkspace(workspace: string): Promise<void> {
    return this.#serialize(workspace, () =>
      rm(path.join(this.#root, workspace), { recursive: true, force: true, maxRetries: 3 }),
    );
  }

  #path(workspace: string, id: string): string {
    return path.join(this.#root, workspace, `${id}.json`);
  }

  async #files(workspace: string): Promise<string[]> {
    try {
      const entries = await readdir(path.join(this.#root, workspace));
      return entries.filter((entry) => entry.endsWith('.json'));
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }

  async #read(workspace: string, id: string): Promise<Presentation> {
    try {
      return JSON.parse(await readFile(this.#path(workspace, id), 'utf8')) as Presentation;
    } catch (error) {
      throw isMissing(error) ? notFound('Presentation') : error;
    }
  }

  /** Writes to a temporary file first, so an interrupted write cannot leave a half-written record. */
  async #write(workspace: string, presentation: Presentation): Promise<void> {
    const target = this.#path(workspace, presentation.id);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(`${target}.tmp`, JSON.stringify(presentation, null, 2), 'utf8');
    await rename(`${target}.tmp`, target);
  }

  #serialize<T>(workspace: string, task: () => Promise<T>): Promise<T> {
    const previous = this.#queues.get(workspace) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.catch(() => undefined);
    this.#queues.set(workspace, settled);
    void settled.then(() => {
      if (this.#queues.get(workspace) === settled) this.#queues.delete(workspace);
    });
    return run;
  }
}
