import { z } from 'zod';
import { drawingElementsSchema } from '../canvas/drawing.schemas.js';
import { publicUserSchema } from '../users/user.schemas.js';

export const MAX_TITLE_LENGTH = 200;
export const DEFAULT_DOCUMENT_TITLE = 'Untitled document';

export const documentAccessSchema = z
  .enum(['owner', 'editor', 'viewer'])
  .describe('Effective permission of the signed-in user on the document');

export const documentIdParamsSchema = z.object({
  documentId: z.uuid().describe('Document id'),
});

const titleSchema = z.string().trim().min(1, 'Title cannot be empty.').max(MAX_TITLE_LENGTH);

export const documentSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  access: documentAccessSchema,
  owner: publicUserSchema,
  teamId: z.uuid().nullable().describe('Team the document was created in; null for personal documents'),
  updatedAt: z.string().describe('ISO 8601 timestamp'),
});

export const documentDetailSchema = documentSummarySchema.extend({
  contentHtml: z.string().describe('Sanitized HTML content'),
  createdAt: z.string().describe('ISO 8601 timestamp'),
});

export const documentPreviewSchema = z.object({
  contentHtml: z.string().describe('Sanitized HTML of the start of the document'),
  canvasElements: drawingElementsSchema.describe('Drawings near the first page, positioned from its top-left corner'),
});

export const documentListSchema = z.object({
  owned: z.array(documentSummarySchema).describe('Documents owned by the signed-in user'),
  sharedWithMe: z.array(documentSummarySchema).describe('Documents other users shared with the signed-in user'),
});

export const createDocumentBodySchema = z.object({
  title: titleSchema.optional().describe(`Defaults to the template's title, or "${DEFAULT_DOCUMENT_TITLE}"`),
  templateId: z.string().optional().describe('Start from a template (ids from GET /api/templates)'),
  teamId: z.uuid().optional().describe('Create the document in this team (ids from GET /api/teams); 404 if not a member'),
});

export type DocumentSummary = z.infer<typeof documentSummarySchema>;
export type DocumentDetail = z.infer<typeof documentDetailSchema>;
export type DocumentPreview = z.infer<typeof documentPreviewSchema>;
export type DocumentList = z.infer<typeof documentListSchema>;
