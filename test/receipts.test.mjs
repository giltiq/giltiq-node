// Unit test for receipt methods: stubs global fetch, no network.
import assert from "node:assert/strict";
import { Giltiq, GiltiqApiError } from "@giltiq/sdk";

const calls = [];
function stub(status, body, binary = false) {
	globalThis.fetch = async (url, init) => {
		calls.push({ url: String(url), headers: init.headers });
		return {
			ok: status < 400,
			status,
			statusText: "x",
			json: async () => body,
			arrayBuffer: async () => new TextEncoder().encode("%PDF").buffer,
		};
	};
}

const client = new Giltiq({ apiKey: "k", retries: 0 });
const ID = "GQ-QC-20260410-A7K2M9P4R3";

stub(200, { receipt_id: ID, reference: "RE-1" });
const r = await client.getQualifiedConfirmation(ID);
assert.equal(r.receipt_id, ID);
assert.equal(calls.at(-1).url, `https://api.giltiq.de/v1/qualified-confirmations/${ID}`);
assert.equal(calls.at(-1).headers["X-API-Key"], "k");

stub(200, { items: [], next_cursor: null });
await client.listQualifiedConfirmations({ reference: "RE 1", target_vat_id: "DE811575812", limit: 5, cursor: "abc" });
const u = new URL(calls.at(-1).url);
assert.equal(u.pathname, "/v1/qualified-confirmations");
assert.equal(u.searchParams.get("reference"), "RE 1");
assert.equal(u.searchParams.get("target_vat_id"), "DE811575812");
assert.equal(u.searchParams.get("limit"), "5");
assert.equal(u.searchParams.get("cursor"), "abc");

await client.listQualifiedConfirmations();
assert.equal(calls.at(-1).url, "https://api.giltiq.de/v1/qualified-confirmations");

const hash = "a".repeat(64);
stub(200, { receipt_id: ID, integrity: "verified", matches_supplied_hash: true });
const v = await client.verifyQualifiedConfirmation(ID, hash);
assert.equal(v.integrity, "verified");
assert.equal(calls.at(-1).url, `https://api.giltiq.de/v1/qualified-confirmations/${ID}/verify?content_hash=${hash}`);
await client.verifyQualifiedConfirmation(ID);
assert.ok(calls.at(-1).url.endsWith("/verify"));

stub(200, null);
const pdf = await client.downloadQualifiedConfirmation(ID, "pdf");
assert.ok(pdf instanceof ArrayBuffer);
assert.equal(calls.at(-1).url, `https://api.giltiq.de/v1/qualified-confirmations/${ID}?format=pdf`);

stub(404, { error: { code: "NOT_FOUND", message: "Receipt not found" } });
await assert.rejects(client.getQualifiedConfirmation("nope"), (e) => e instanceof GiltiqApiError && e.status === 404 && e.code === "NOT_FOUND");

console.log("ok: receipt methods");
