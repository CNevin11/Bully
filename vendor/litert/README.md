# LiteRT.js runtime
Google AI Edge LiteRT.js 2.5.3, @litertjs/core, and @litertjs/wasm-utils 2.6.0,
Apache-2.0. Source: https://github.com/google-ai-edge/LiteRT/tree/main/litert/js
Package URLs: https://www.npmjs.com/package/@litertjs/core/v/2.5.3
and https://www.npmjs.com/package/@litertjs/wasm-utils/v/2.6.0.
The core index.js is bundled as runtime.js with esbuild (ESM, browser, source map);
the single-threaded standard and compatibility WASM assets are unmodified npm package files.
Rebuild: install the pinned packages and run
`npx esbuild node_modules/@litertjs/core/dist/index.js --bundle --format=esm --platform=browser --sourcemap --outfile=vendor/litert/runtime.js`.
The WASM files can be obtained from the pinned core package; source is available at the upstream repository.
