// Emits dist/index.cjs (+ index.d.cts) next to the ESM build so that
// require("@giltiq/sdk") works on every supported Node version.
import { copyFileSync, renameSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";

execFileSync("npx", ["tsc", "-p", "tsconfig.cjs.json"], { stdio: "inherit" });
renameSync("dist/.cjs-tmp/index.js", "dist/index.cjs");
rmSync("dist/.cjs-tmp", { recursive: true, force: true });
copyFileSync("dist/index.d.ts", "dist/index.d.cts");
