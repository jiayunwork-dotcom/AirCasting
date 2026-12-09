const { EsbuildPlugin } = require('esbuild-loader')
const CompressionPlugin = require('compression-webpack-plugin')
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer')
const MomentTimezoneDataPlugin = require('moment-timezone-data-webpack-plugin');
const webpack = require('webpack');

module.exports = (webpackConfig) => {
  // Maps are generated for the Sentry upload but stay unreferenced: nothing in
  // the published JavaScript or CSS may point at them, and they are deleted
  // from the packs directory once the build has uploaded them.
  webpackConfig.devtool = 'hidden-source-map'
  webpackConfig.stats = 'normal'
  webpackConfig.bail = true

  if (process.env.ANALYZE_BUNDLE) {
    webpackConfig.plugins.push(new BundleAnalyzerPlugin())
  }

  webpackConfig.plugins.push(
    new CompressionPlugin({
      filename: '[path][base].gz[query]',
      algorithm: 'gzip',
      // No `map` here: source maps must not be published, not even compressed.
      test: /\.(js|css|html|json|ico|svg|eot|otf|ttf)$/
    }),
    // Ignore all moment.js locales
    new webpack.IgnorePlugin({
      resourceRegExp: /^\.\/locale$/,
      contextRegExp: /moment$/,
    }),
    // Optimize moment-timezone
    new MomentTimezoneDataPlugin({
      startYear: 2018,
      endYear: 2028,
    }),
  )

  const prodOptimization = {
    minimize: true,
    minimizer: [
      new EsbuildPlugin({
        target: 'es2015',
        css: true  // Apply minification to CSS assets
      })
    ]
  }

  Object.assign(webpackConfig.optimization, prodOptimization);

  return webpackConfig;
}
