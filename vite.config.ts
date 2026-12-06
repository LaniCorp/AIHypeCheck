import { defineConfig, type Plugin } from "vite";

// The Content-Security-Policy in index.html is the production policy, kept
// literal there so it can be audited by reading one file. The dev server needs
// one extra permission: a websocket to itself for hot reload. This plugin adds
// it in `vite dev` only; the built site keeps the policy exactly as written.
function devCsp(): Plugin {
  return {
    name: "receipts-dev-csp",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace(
        "; connect-src 'none';",
        // Vite's dev client also starts a small worker from a blob: URL.
        "; connect-src ws://localhost:* ws://127.0.0.1:*; worker-src blob:;",
      );
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works under any GitHub Pages sub-path.
  base: "./",
  plugins: [devCsp()],
  build: {
    target: "es2022",
    sourcemap: true,
    // Vite's preload helper calls fetch(). The page has one script and no
    // use for it, and leaving it out keeps the built code free of any
    // network call.
    modulePreload: false,
  },
});
