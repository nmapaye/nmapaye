import { getCollection } from 'astro:content';

export function getPublishedWriting() {
  return getCollection('writing', ({ data }) => !data.draft);
}
