const { sentryWebpackPlugin } = require("@sentry/webpack-plugin");
const { publicRootPath, publicOutputPath } = require("./config");

const packsDirectory = `./${publicRootPath}/${publicOutputPath}`;

// Source maps are generated for one reason only: so Sentry can symbolicate
// production stack traces. They are uploaded to Sentry during the build and
// then deleted — they must never end up in the published packs directory or
// in the manifest Rails reads.
const sentryPluginOptions = () => ({
  authToken: process.env.SENTRY_AUTH_TOKEN,
  org: process.env.SENTRY_ORG || "habitatmap",
  project: process.env.SENTRY_PROJECT || "aircasting-web",
  // The build must only talk to the configured Sentry (SENTRY_URL when set),
  // never to Sentry's SaaS telemetry ingest.
  telemetry: false,
  sourcemaps: {
    // The upload looks up each bundle's map next to the bundle itself, so the
    // JavaScript files are what needs to be scanned. The gzip copies are
    // excluded: they decompress to the very same bytes and would only upload
    // duplicate artifacts for the same URL.
    assets: [`${packsDirectory}/**/*.js`],
    // Maps are deleted once the build has finished uploading them — and also
    // when no upload is configured at all, so the published packs directory
    // never carries them either way. The gzip copies are matched too: current
    // builds never create them, but a stale one must not survive a deploy.
    filesToDeleteAfterUpload: [
      `${packsDirectory}/**/*.map`,
      `${packsDirectory}/**/*.map.gz`,
    ],
  },
});

const createSentryPlugin = () => sentryWebpackPlugin(sentryPluginOptions());

module.exports = { createSentryPlugin, sentryPluginOptions };
