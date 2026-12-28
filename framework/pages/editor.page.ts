import type { Locator, Page } from '@playwright/test';

export class EditorPage {
  readonly #page: Page;
  readonly #workspaceUrl: string;
  readonly name: Locator;
  readonly theme: Locator;
  readonly layout: Locator;
  readonly title: Locator;
  readonly content: Locator;
  readonly currentSlide: Locator;
  readonly slides: Locator;
  readonly saveButton: Locator;
  readonly saveStatus: Locator;
  readonly closeButton: Locator;
  readonly notifications: Locator;
  readonly fitNote: Locator;
  readonly errorMessage: Locator;

  constructor(page: Page, workspaceUrl: string) {
    this.#page = page;
    this.#workspaceUrl = workspaceUrl;
    this.name = page.getByRole('textbox', { name: 'Presentation name' });
    this.theme = page.getByLabel('Theme');
    this.layout = page.getByLabel('Layout');
    this.title = page.getByRole('textbox', { name: 'Slide title' });
    this.content = page.getByRole('textbox', { name: 'Slide content' });
    this.currentSlide = page.getByRole('group', { name: 'Current slide' });
    this.slides = page.getByRole('navigation', { name: 'Slides' }).getByRole('listitem');
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.saveStatus = page.getByRole('status', { name: 'Save status' });
    this.closeButton = page.getByRole('button', { name: 'Close presentation' });
    this.notifications = page.getByRole('status', { name: 'Notifications' });
    this.fitNote = page.getByRole('status', { name: 'Slide fit' });
    this.errorMessage = page.getByRole('alert');
  }

  async goto(presentationId: string): Promise<void> {
    await this.#page.goto(`${this.#workspaceUrl}/p/${presentationId}`);
  }

  slide(position: number): Locator {
    return this.slides.nth(position - 1).getByRole('button');
  }

  button(name: string): Locator {
    return this.#page.getByRole('button', { name, exact: true });
  }

  dialog(name: string): Locator {
    return this.#page.getByRole('dialog', { name });
  }

  /** Slide titles in order, read from the slide list. */
  async slideTitles(): Promise<string[]> {
    const captions = await this.slides.getByRole('button').allTextContents();
    return captions.map((caption) => caption.replace(/^Slide \d+: /, ''));
  }

  async insertTemplate(name: string): Promise<void> {
    await this.button('Insert from library').click();
    const library = this.dialog('Template library');
    await library.getByRole('button', { name, exact: true }).click();
    await library.getByRole('button', { name: 'Insert template' }).click();
  }
}
