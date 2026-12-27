import esbuild from "esbuild";
import builtins from "builtin-modules";
import { readFileSync } from "node:fs";

const prod = process.argv[2] === "production";
const ctx = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtins],
  format: "cjs",
  target: "es2022",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  minify: prod,
  banner: { js: `/*!\nInBooks includes Cytoscape.js:\n\n${readFileSync("node_modules/cytoscape/LICENSE", "utf8").trim()}\n*/` },
  outfile: "main.js",
});
if (prod) { await ctx.rebuild(); process.exit(0); } else await ctx.watch();
