import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canvasSceneSchema } from './canvas.schemas.js';

/** Written by the web converter for old drawings, whose tests keep it up to date. */
const CONVERTED_LEGACY_SCENE_URL = new URL('../../../../../fixtures/converted-legacy-scene.json', import.meta.url);

describe('canvasSceneSchema', () => {
  it('accepts a drawing converted from the old format', () => {
    const scene: unknown = JSON.parse(readFileSync(CONVERTED_LEGACY_SCENE_URL, 'utf8'));
    expect(canvasSceneSchema.safeParse(scene).error).toBeUndefined();
  });
});
