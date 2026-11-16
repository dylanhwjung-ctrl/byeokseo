// Compiles the hand-written Ink (story/ch1.ink) with inkjs into src/story/story.json.
// CLI: `npm run ink` (exit 1 on any compile error).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Compiler, CompilerOptions } from 'inkjs/full';

export function compileInkFile(path: string): { json: object; errors: string[] } {
  const errors: string[] = [];
  const abs = resolve(path);
  const fileHandler = {
    ResolveInkFilename: (name: string) => resolve(dirname(abs), name),
    LoadInkFileContents: (name: string) => readFileSync(name, 'utf8'),
  };
  const options = new CompilerOptions(abs, [], false, (message: string, type: number) => {
    if (type === 2) errors.push(message);
  }, fileHandler);
  let json: object = {};
  try {
    const story = new Compiler(readFileSync(abs, 'utf8'), options).Compile();
    if (!errors.length) json = JSON.parse(story.ToJson()!) as object;
  } catch (e) {
    if (!errors.length) errors.push(String(e));
  }
  return { json, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { json, errors } = compileInkFile(resolve(root, 'story/ch1.ink'));
  if (errors.length) {
    console.error(`ink compile failed:\n${errors.join('\n')}`);
    process.exit(1);
  }
  writeFileSync(resolve(root, 'src/story/story.json'), JSON.stringify(json) + '\n');
  console.log('ink: wrote src/story/story.json');
}
