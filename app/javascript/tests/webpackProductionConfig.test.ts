/**
 * @jest-environment node
 *
 * Regression tests for the production build's sourcemap handling.
 *
 * The bug: `npm run build` left the Sentry-only source maps (and their gzip
 * copies) in public/packs and listed them in the manifest Rails serves, while
 * the published JavaScript and CSS pointed straight at them. The fix keeps
 * maps as build-only artifacts: generated so Sentry can symbolicate stack
 * traces, uploaded during the build, then deleted — never deployed, never
 * listed, never referenced. These tests pin the config that guarantees it.
 *
 * (Node environment: the webpack config pulls in esbuild, whose realm
 * invariants jsdom breaks.)
 */

jest.mock("../../../config/webpack/sentry", () => {
  const actual = jest.requireActual("../../../config/webpack/sentry");
  return {
    ...actual,
    // Tag the plugin so the production config can be checked for exactly one
    // Sentry plugin instance (a duplicate would upload every map twice).
    createSentryPlugin: jest.fn(() => ({ __sentryPluginStub: true })),
  };
});

const webpackConfig = require("../../../config/webpack/webpack.config.js");
const {
  sentryPluginOptions,
} = require("../../../config/webpack/sentry");
const {
  removeSourceMapsFromManifest,
  isSourceMapAsset,
} = require("../../../config/webpack/manifestTransform");

const productionConfig = () => webpackConfig({}, { mode: "production" });
const developmentConfig = () => webpackConfig({}, { mode: "development" });

const findPlugin = (config: any, constructorName: string) =>
  config.plugins.find((p: any) => p.constructor.name === constructorName);

const isSentryStub = (p: any) => p && p.__sentryPluginStub === true;

describe("production devtool", () => {
  it("generates maps for the Sentry upload without referencing them from published assets", () => {
    // hidden-source-map: maps are emitted for the upload, but no
    // sourceMappingURL comment is added to the delivered JavaScript or CSS.
    expect(productionConfig().devtool).toBe("hidden-source-map");
  });

  it("keeps development maps for local debugging", () => {
    expect(developmentConfig().devtool).toBe("cheap-module-source-map");
  });
});

describe("gzip compression", () => {
  it("still compresses the page scripts and styles but never source maps", () => {
    const compression = findPlugin(productionConfig(), "CompressionPlugin");
    const test: RegExp = compression.options.test;

    expect(test.test("runtime-abc123.js")).toBe(true);
    expect(test.test("css/auth-abc123.css")).toBe(true);
    expect(test.test("runtime-abc123.js.map")).toBe(false);
    expect(test.test("css/auth-abc123.css.map")).toBe(false);
  });
});

describe("Sentry plugin", () => {
  it("is registered exactly once in production so every map is uploaded exactly once", () => {
    const sentries = productionConfig().plugins.filter(isSentryStub);
    expect(sentries).toHaveLength(1);
  });

  it("is not registered in development", () => {
    expect(developmentConfig().plugins.filter(isSentryStub)).toHaveLength(0);
  });

  it("scans the published JavaScript for upload, not the gzip duplicates", () => {
    const { sourcemaps } = sentryPluginOptions();
    expect(sourcemaps.assets).toEqual(["./public/packs/**/*.js"]);
    for (const pattern of sourcemaps.assets) {
      expect(pattern.endsWith(".gz")).toBe(false);
    }
  });

  it("deletes the maps after the build so they are never delivered, upload or not", () => {
    const { sourcemaps } = sentryPluginOptions();
    expect(sourcemaps.filesToDeleteAfterUpload).toEqual([
      "./public/packs/**/*.map",
      "./public/packs/**/*.map.gz",
    ]);
  });

  it("only talks to the configured Sentry, never to SaaS telemetry", () => {
    expect(sentryPluginOptions().telemetry).toBe(false);
  });

  it("reads credentials from the environment with the project defaults", () => {
    const env = process.env;
    const saved = { ...env };
    try {
      delete env.SENTRY_AUTH_TOKEN;
      delete env.SENTRY_ORG;
      delete env.SENTRY_PROJECT;
      expect(sentryPluginOptions().authToken).toBeUndefined();
      expect(sentryPluginOptions().org).toBe("habitatmap");
      expect(sentryPluginOptions().project).toBe("aircasting-web");

      env.SENTRY_AUTH_TOKEN = "token";
      env.SENTRY_ORG = "org";
      env.SENTRY_PROJECT = "project";
      expect(sentryPluginOptions().authToken).toBe("token");
      expect(sentryPluginOptions().org).toBe("org");
      expect(sentryPluginOptions().project).toBe("project");
    } finally {
      process.env = saved;
    }
  });
});

describe("packs manifest", () => {
  it("is not transformed in development, so local debugging maps stay listed", () => {
    const manifest = findPlugin(developmentConfig(), "WebpackAssetsManifest");
    expect(manifest.options.transform == null).toBe(true);
  });

  it("drops source maps and their gzip copies in production", () => {
    const manifest = findPlugin(productionConfig(), "WebpackAssetsManifest");
    expect(typeof manifest.options.transform).toBe("function");
  });

  it("keeps both Rails page entries on the same shared runtime script", () => {
    // The auth and react-app layouts both resolve their scripts through the
    // manifest entrypoints; runtimeChunk 'single' is what makes them share
    // one runtime bundle URL (uploaded with exactly one map).
    expect(productionConfig().optimization.runtimeChunk).toBe("single");
  });
});

describe("removeSourceMapsFromManifest", () => {
  // Mirrors what `npm run build` used to write to public/packs/manifest.json.
  const builtManifest = {
    "auth.js": "/packs/auth-d5f2892e.js",
    "auth.js.map": "/packs/auth-d5f2892e.js.map",
    "auth.css": "/packs/css/auth-7fc4a24b.css",
    "auth.css.map": "/packs/css/auth-7fc4a24b.css.map",
    "auth-d5f2892e.js.gz": "/packs/auth-d5f2892e.js.gz",
    "auth-d5f2892e.js.map.gz": "/packs/auth-d5f2892e.js.map.gz",
    "css/auth-7fc4a24b.css.gz": "/packs/css/auth-7fc4a24b.css.gz",
    "css/auth-7fc4a24b.css.map.gz": "/packs/css/auth-7fc4a24b.css.map.gz",
    "runtime.js": "/packs/runtime-becf0bd1.js",
    "runtime.js.map": "/packs/runtime-becf0bd1.js.map",
    "runtime-becf0bd1.js.gz": "/packs/runtime-becf0bd1.js.gz",
    "runtime-becf0bd1.js.map.gz": "/packs/runtime-becf0bd1.js.map.gz",
    "auth.svg": "/packs/static/b2b3781f.svg",
    entrypoints: {
      auth: {
        assets: {
          js: ["/packs/runtime-becf0bd1.js", "/packs/auth-d5f2892e.js"],
          css: ["/packs/css/auth-7fc4a24b.css"],
          map: [
            "/packs/runtime-becf0bd1.js.map",
            "/packs/auth-d5f2892e.js.map",
            "/packs/css/auth-7fc4a24b.css.map",
          ],
        },
      },
      "react-app": {
        assets: {
          js: ["/packs/runtime-becf0bd1.js", "/packs/react-app-85ae8f08.js"],
          css: ["/packs/css/react-app-05f69fdb.css"],
          map: [
            "/packs/runtime-becf0bd1.js.map",
            "/packs/react-app-85ae8f08.js.map",
          ],
        },
      },
    },
  };

  it("removes every map and map gzip entry but keeps the deliverables", () => {
    const cleaned = removeSourceMapsFromManifest(builtManifest);

    expect(Object.keys(cleaned).sort()).toEqual([
      "auth-d5f2892e.js.gz",
      "auth.css",
      "auth.js",
      "auth.svg",
      "css/auth-7fc4a24b.css.gz",
      "entrypoints",
      "runtime-becf0bd1.js.gz",
      "runtime.js",
    ]);
  });

  it("removes the map groups from the entrypoints Rails iterates", () => {
    const cleaned = removeSourceMapsFromManifest(builtManifest);

    expect(cleaned.entrypoints.auth.assets).toEqual({
      js: ["/packs/runtime-becf0bd1.js", "/packs/auth-d5f2892e.js"],
      css: ["/packs/css/auth-7fc4a24b.css"],
    });
    // Both page entries keep referencing the one shared runtime script URL.
    expect(cleaned.entrypoints["react-app"].assets.js[0]).toBe(
      "/packs/runtime-becf0bd1.js"
    );
    expect(cleaned.entrypoints.auth.assets.js[0]).toBe(
      "/packs/runtime-becf0bd1.js"
    );
  });

  it("leaves no map URL anywhere in the manifest", () => {
    const cleaned = removeSourceMapsFromManifest(builtManifest);
    expect(JSON.stringify(cleaned)).not.toMatch(/\.map(\.gz)?["']/);
  });

  it("does not mistake a script with map in its name for a source map", () => {
    expect(isSourceMapAsset("js/sourcemap-viewer-abc123.js")).toBe(false);
    expect(isSourceMapAsset("js/sourcemap-viewer-abc123.js.gz")).toBe(false);
    expect(isSourceMapAsset("js/sourcemap-viewer-abc123.js.map")).toBe(true);
    expect(isSourceMapAsset("js/sourcemap-viewer-abc123.js.map.gz")).toBe(true);
  });
});
