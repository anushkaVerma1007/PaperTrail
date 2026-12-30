import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["web/ops.tsx", "web/customer.tsx"],
  outdir: "dist",
  bundle: true,
  external: ["/inter.woff2"],
  minify: true,
  jsx: "automatic",
});
copyFileSync("web/index.html", "dist/index.html");
copyFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "dist/inter.woff2",
);
