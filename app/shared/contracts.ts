/** Types shared by the server, the browser client and the test framework's API client. */

export type LayoutId = 'title' | 'title-content' | 'split' | 'quote';
export type ThemeId = 'harbor' | 'graphite' | 'orchard';
export type Alignment = 'left' | 'center' | 'right';

export interface SlideContent {
  layout: LayoutId;
  align: Alignment;
  title: string;
  body: string;
}

export interface Slide extends SlideContent {
  id: string;
}

export interface Presentation {
  id: string;
  name: string;
  theme: ThemeId;
  slides: Slide[];
  /** Increases by one on every save. A save based on an older revision is rejected with 409. */
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface PresentationSummary {
  id: string;
  name: string;
  theme: ThemeId;
  slideCount: number;
  updatedAt: string;
}

export interface CreatePresentationRequest {
  name: string;
  theme?: ThemeId;
}

export interface UpdatePresentationRequest {
  name: string;
  theme: ThemeId;
  slides: Slide[];
  revision: number;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  slides: SlideContent[];
}

export interface GenerateRequest {
  topic: string;
  slideCount: number;
}

export interface GenerateResponse {
  slides: SlideContent[];
}

export interface ApiError {
  error: { code: string; message: string };
}
