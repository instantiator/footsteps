import { registerHooks } from "node:module";

/**
 * Lets plain Node import the app's TypeScript, whose relative imports leave off `.ts` as the bundler allows: an
 * extensionless relative import that doesn't resolve is retried with `.ts`. Load it with `node --import`.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!/^\.\.?\//.test(specifier) || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
