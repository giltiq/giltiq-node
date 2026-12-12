// Smoke test: both module systems must load the built package and expose the same API.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esm = await import("@giltiq/sdk");
const cjs = require("@giltiq/sdk");

for (const mod of [esm, cjs]) {
	assert.equal(typeof mod.Giltiq, "function");
	assert.equal(typeof mod.GiltiqApiError, "function");
}
console.log("ok: ESM and CJS entry points load");
