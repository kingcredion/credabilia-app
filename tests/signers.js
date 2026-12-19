// The written guides (content/signer-guides), in their site order, as the database hands them to the pages.
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../content/signer-guides/', import.meta.url);
export const GUIDE_FILES = readdirSync(dir).map(file => ({ file, ...JSON.parse(readFileSync(new URL(file, dir), 'utf8')) })).sort((a, b) => a.position - b.position);
export const SIGNERS = GUIDE_FILES.map(({ file, position, ...guide }) => guide);
