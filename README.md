# @giltiq/sdk

Node.js SDK for the [Giltiq VAT Validation API](https://giltiq.de).

## Installation

```bash
npm install @giltiq/sdk
```

## Usage

```typescript
import { Giltiq } from "@giltiq/sdk";

const client = new Giltiq({ apiKey: "your-api-key" });

// Validate a VAT ID
const result = await client.validate("DE123456789");
console.log(result.valid, result.company_name);

// Check usage
const usage = await client.usage();
console.log(usage.requests);

// Check API status
const status = await client.status();
console.log(status.sources);

// Accounts created without an email (agents) must claim one before checkout
if ((await client.claimStatus()).status === "unclaimed") {
  const { claim_url } = await client.claim(); // hand this link to a human (valid 1h)
  // or: await client.claim({ email: "billing@example.com" }) to send the verification mail now
}
```

### Qualified Confirmation (German BZSt)

```typescript
const result = await client.validate("DE123456789", {
  requester_vat_id: "DE987654321",
  company_name: "Example GmbH",
  company_city: "Berlin",
  company_zip: "10115",
  company_street: "Unter den Linden 1",
  reference: "RE-2026-0042", // your own label, stored on the receipt
});

if (result.qualified_confirmation) {
  console.log(result.qualified_confirmation.name_match, result.qualified_confirmation.receipt_id);
}
```

`requester_vat_id` is required for qualified requests: it must be your own German VAT
ID (DE + 9 digits) and is sent to BZSt as the requesting party. A missing or non-German
value returns 400 `INVALID_REQUESTER_VAT_ID` before BZSt is called. Receipts belong to your
account (not the API key), so they survive key rotation and plan downgrades.

### Receipts

```typescript
const receipt = await client.getQualifiedConfirmation("GQ-QC-20260410-A7K2M9P4R3");
const { items, next_cursor } = await client.listQualifiedConfirmations({ reference: "RE-2026-0042" });

// Auditor check: public endpoint, optionally pass the hash printed on the receipt
const check = await client.verifyQualifiedConfirmation(receipt.receipt_id, receipt.content_hash ?? undefined);
// check.integrity: "verified" | "mismatch" | "unhashed"

const pdf = await client.downloadQualifiedConfirmation(receipt.receipt_id, "pdf"); // ArrayBuffer
```

### Error Handling

```typescript
import { Giltiq, GiltiqApiError } from "@giltiq/sdk";

try {
  const result = await client.validate("INVALID");
} catch (error) {
  if (error instanceof GiltiqApiError) {
    console.error(error.code, error.message, error.status);
  }
}
```

Qualified confirmations are included from the Starter plan: 100 per account and
calendar month on Starter, 1,000 on Business. Free keys get `PLAN_REQUIRED` (402).
Once the allowance is used up, the API returns 402 `QUALIFIED_QUOTA_EXCEEDED` until
the next month; the error carries `limit`, `used` and `upgradeUrl`:

```typescript
try {
  await client.validate("DE123456789", { requester_vat_id: "DE987654321" });
} catch (error) {
  if (error instanceof GiltiqApiError && error.code === "QUALIFIED_QUOTA_EXCEEDED") {
    console.warn(`Used ${error.used} of ${error.limit}. Upgrade: ${error.upgradeUrl}`);
  }
}
```

## Configuration

```typescript
const client = new Giltiq({
  apiKey: "your-api-key",
  baseUrl: "https://api.giltiq.de", // default
  timeout: 15000, // ms, default
  retries: 2, // default
});
```

## Documentation

Full API documentation at [giltiq.de/docs](https://giltiq.de/docs).

## License

MIT
