import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { currentUserId, sessionSecurity } from '../../lib/authentication.js';
import { errorResponseSchema } from '../../lib/errors.js';
import { documentIdParamsSchema } from '../documents/document.schemas.js';
import { canvasResponseSchema, MAX_CANVAS_BODY_BYTES, saveCanvasBodySchema } from './canvas.schemas.js';
import type { CanvasService } from './canvas.service.js';

interface CanvasRoutesOptions {
  canvasService: CanvasService;
}

export const canvasRoutes: FastifyPluginAsyncZod<CanvasRoutesOptions> = async (app, options) => {
  const { canvasService } = options;
  app.addHook('preHandler', app.authenticate);

  app.get(
    '/api/documents/:documentId/canvas',
    {
      schema: {
        tags: ['canvas'],
        summary: 'Load the canvas around a document',
        description: 'Drawings and page position. Available to anyone with access to the document. Scenes saved before version 2 are returned in their original format.',
        security: sessionSecurity,
        params: documentIdParamsSchema,
        response: { 200: canvasResponseSchema, 401: errorResponseSchema, 404: errorResponseSchema },
      },
    },
    async (request) => canvasService.getCanvas(currentUserId(request), request.params.documentId),
  );

  app.put(
    '/api/documents/:documentId/canvas',
    {
      bodyLimit: MAX_CANVAS_BODY_BYTES,
      schema: {
        tags: ['canvas'],
        summary: 'Save the canvas around a document',
        description:
          'Owner or editor only. Replaces the whole scene; only format version 2 is accepted. ' +
          '`baseRevision` must match the stored scene, otherwise 409 is returned so nobody overwrites drawings they have not seen. ' +
          `Max ${MAX_CANVAS_BODY_BYTES / (1024 * 1024)} MB. The canvas is never part of the printed document.`,
        security: sessionSecurity,
        params: documentIdParamsSchema,
        body: saveCanvasBodySchema,
        response: {
          200: canvasResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
          409: errorResponseSchema,
          413: errorResponseSchema,
        },
      },
    },
    async (request) => canvasService.saveCanvas(currentUserId(request), request.params.documentId, request.body),
  );
};
