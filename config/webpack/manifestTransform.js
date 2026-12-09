// The production packs manifest is how Rails finds the scripts and styles of
// a deployment, so every URL it lists must exist in the delivered directory.
// Source maps never make it there — they are uploaded to Sentry and deleted
// during the build — so the manifest must not mention them, neither as
// top-level entries nor inside the entrypoints Rails iterates. Their gzip
// copies go with them.
const isSourceMapAsset = (assetName) => /\.map(\.gz)?$/.test(assetName);

const removeSourceMapsFromEntrypoint = (entrypoint) => {
  const cleaned = {};

  for (const [property, value] of Object.entries(entrypoint)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      // Extension-grouped assets, e.g. { js: [...], css: [...], map: [...] }.
      const groups = {};

      for (const [extension, urls] of Object.entries(value)) {
        if (extension === "map") continue;

        groups[extension] = Array.isArray(urls)
          ? urls.filter((url) => !isSourceMapAsset(url))
          : urls;
      }

      cleaned[property] = groups;
    } else {
      cleaned[property] = value;
    }
  }

  return cleaned;
};

// webpack-assets-manifest `transform` hook: receives the manifest object
// (flat entries plus the `entrypoints` section) and returns what gets written
// to manifest.json.
const removeSourceMapsFromManifest = (assets) => {
  const cleaned = {};

  for (const [key, value] of Object.entries(assets)) {
    if (isSourceMapAsset(key)) continue;

    cleaned[key] =
      key === "entrypoints" && value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([name, entrypoint]) => [
              name,
              removeSourceMapsFromEntrypoint(entrypoint),
            ])
          )
        : value;
  }

  return cleaned;
};

module.exports = { removeSourceMapsFromManifest, isSourceMapAsset };
