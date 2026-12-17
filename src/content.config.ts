import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const work = defineCollection({
  loader: glob({ base: './src/content/work', pattern: '*.mdx' }),
  schema: z.object({
    title: z.string(),
    // Set to false to take a project off the site: card, page and links.
    show: z.boolean().default(true),
    order: z.number(),
    icon: z.enum(['tube', 'panel', 'bubble', 'oyster']),
    label: z.string(),
    blurb: z.string(),
    description: z.string(),
    media: z.union([
      z.object({
        clip: z.string(),
        large: z.string().optional(),
        poster: z.string(),
        alt: z.string(),
        width: z.number(),
        height: z.number(),
        // Which part stays in view when the card crops the sides, like "30% 50%".
        focus: z.string().optional(),
      }),
      z.object({ scene: z.enum(['desk', 'how']), alt: z.string() }),
    ]),
    facts: z.array(z.object({ name: z.string(), value: z.string() })).default([]),
    repo: z.url().optional(),
  }),
});

export const collections = { work };
