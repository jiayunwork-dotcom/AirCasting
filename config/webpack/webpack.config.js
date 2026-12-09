const baseConfig = require("./base");
const { createSentryPlugin } = require("./sentry");

module.exports = (_, argv) => {
  let webpackConfig = baseConfig(argv.mode);

  if (argv.mode === "development") {
    const devConfig = require("./development");
    devConfig(webpackConfig);
  }

  if (argv.mode === "production") {
    const prodConfig = require("./production");
    prodConfig(webpackConfig);

    // Exactly one Sentry plugin, production only: it injects debug ids,
    // uploads the source maps, and — via `filesToDeleteAfterUpload` — removes
    // them from the packs directory once the build is done with them. Without
    // an auth token it skips the upload but still removes the maps.
    webpackConfig.plugins = [
      ...(webpackConfig.plugins || []),
      createSentryPlugin(),
    ];
  }

  return webpackConfig;
};
