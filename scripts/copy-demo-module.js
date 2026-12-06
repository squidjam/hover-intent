import { mkdir, readFile, writeFile } from 'node:fs/promises';

const outputDirectory = new URL('../docs/dist/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });

const moduleSource = await readFile(new URL('../dist/index.js', import.meta.url), 'utf8');
const browserModule = moduleSource.replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');
await writeFile(new URL('index.js', outputDirectory), browserModule);
