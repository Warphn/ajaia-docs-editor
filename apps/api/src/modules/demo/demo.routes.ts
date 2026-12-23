import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

interface DemoRoutesOptions {
  demoResetHours: number | undefined;
}

export const demoRoutes: FastifyPluginAsyncZod<DemoRoutesOptions> = async (app, options) => {
  app.get(
    '/api/demo',
    {
      schema: {
        tags: ['demo'],
        summary: 'Get the public demo settings',
        description: 'Lets the sign-in page tell visitors that their changes are temporary. No session needed.',
        response: {
          200: z.object({
            resetIntervalHours: z
              .number()
              .nullable()
              .describe('Demo data is restored to the examples after this many hours; null when it never is'),
          }),
        },
      },
    },
    async () => ({ resetIntervalHours: options.demoResetHours ?? null }),
  );
};
