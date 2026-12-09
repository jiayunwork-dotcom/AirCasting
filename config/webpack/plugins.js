const { devServerPort } = require("./config");
// Extracts CSS into .css file
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const RemoveEmptyScriptsPlugin = require("webpack-remove-empty-scripts");
const WebpackAssetsManifest = require("webpack-assets-manifest");
const Dotenv = require("dotenv-webpack");
const {
  removeSourceMapsFromManifest,
} = require("./manifestTransform");

module.exports = (isProduction) => {
  const devServerManifestPublicPath = `http://localhost:${devServerPort}/packs/`;
  const plugins = [
    new Dotenv(),
    new WebpackAssetsManifest({
      output: "manifest.json",
      writeToDisk: true,
      publicPath: isProduction ? true : devServerManifestPublicPath,
      entrypoints: true,
      entrypointsUseAssets: true,
      // Production only: source maps are uploaded to Sentry and deleted from
      // the packs directory during the build, so the manifest Rails serves
      // from must not list them. Development keeps them listed for local
      // debugging.
      ...(isProduction ? { transform: removeSourceMapsFromManifest } : {}),
    }),
    new RemoveEmptyScriptsPlugin(),
  ];

  const hash = isProduction ? "-[contenthash:8]" : "";
  plugins.push(
    new MiniCssExtractPlugin({
      filename: `css/[name]${hash}.css`,
      chunkFilename: `css/[id]${hash}.css`,
    })
  );

  return plugins;
};
