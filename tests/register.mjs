/**
 * Lets Node run the app's own TypeScript modules in tests.
 *
 * Node strips types natively, but it doesn't know the `@/` path alias from
 * tsconfig, and app code imports without file extensions the way Metro
 * expects. This resolve hook maps both onto real .ts files. Only pure modules
 * (no React Native imports) are tested this way.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXTENSIONS = ['.ts', '.tsx', '/index.ts'];

function withExtension(base) {
  if (path.extname(base) && existsSync(base)) {
    return base;
  }
  return EXTENSIONS.map((ext) => base + ext).find((file) => existsSync(file)) ?? null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = null;
    if (specifier.startsWith('@/')) {
      target = withExtension(path.join(root, 'src', specifier.slice(2)));
    } else if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:')
    ) {
      target = withExtension(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
    }
    return nextResolve(target ? pathToFileURL(target).href : specifier, context);
  },
});
