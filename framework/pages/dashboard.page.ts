import type { Locator, Page } from '@playwright/test';

export class DashboardPage {
  readonly #page: Page;
  readonly #url: string;
  readonly heading: Locator;
  readonly newPresentation: Locator;
  readonly presentations: Locator;

  constructor(page: Page, url: string) {
    this.#page = page;
    this.#url = url;
    this.heading = page.getByRole('heading', { name: 'Presentations', exact: true });
    this.newPresentation = page.getByRole('button', { name: 'New presentation' });
    this.presentations = page.getByRole('list', { name: 'Presentations' }).getByRole('listitem');
  }

  async goto(): Promise<void> {
    await this.#page.goto(this.#url);
  }

  presentation(name: string): Locator {
    return this.presentations.filter({
      has: this.#page.getByRole('link', { name, exact: true }),
    });
  }

  async create(name: string): Promise<void> {
    await this.newPresentation.click();
    const dialog = this.#page.getByRole('dialog', { name: 'New presentation' });
    await dialog.getByLabel('Presentation name').fill(name);
    await dialog.getByRole('button', { name: 'Create' }).click();
  }

  async open(name: string): Promise<void> {
    await this.#page.getByRole('link', { name, exact: true }).click();
  }
}
