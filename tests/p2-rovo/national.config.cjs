const base = require('node:path').resolve(__dirname, '../../src/p2-rovo/national');
module.exports = {
  testDir: __dirname, testMatch: 'national.spec.cjs', outputDir: base + '/build/test-results',
  use: { baseURL: 'http://127.0.0.1:4198', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl'] } },
  webServer: {
    cwd: base,
    command: '../../../static/command-map/node_modules/.bin/vite preview --host 127.0.0.1 --port 4198 --strictPort',
    url: 'http://127.0.0.1:4198',
  },
};
