export interface GiltiqConfig {
	apiKey: string;
	baseUrl?: string;
	timeout?: number;
	retries?: number;
}

export interface ValidationResult {
	valid: boolean | null;
	vat_id: string;
	country_code: string;
	vat_number: string;
	company_name: string | null;
	company_address: string | null;
	source: string;
	source_timestamp: string;
	cache: boolean;
	qualified_confirmation: QualifiedConfirmation | null;
	request_id: string;
	requested_at: string;
}

/** BZSt field-level match result (§ 18e UStG). */
export type MatchResult = "match" | "mismatch" | "not_queried" | "not_provided";

export interface QualifiedConfirmation {
	name_match: MatchResult;
	city_match: MatchResult;
	zip_match: MatchResult;
	street_match: MatchResult;
	/** Giltiq-issued receipt ID, usable with GET /v1/qualified-confirmations/{receipt_id}. */
	receipt_id: string | null;
	issued_at: string | null;
	/** SHA-256 (hex) over the receipt content. Absent on receipts issued before checksums existed. */
	content_hash?: string | null;
	/** Always "giltiq-issued": a Giltiq audit record, not an official BZSt document. */
	source?: "giltiq-issued";
}

export type ReceiptFormat = "json" | "html" | "pdf";

/** A stored qualified confirmation receipt (GET /v1/qualified-confirmations/{receipt_id}). */
export interface QualifiedConfirmationReceipt {
	receipt_id: string;
	/** 0 = issued before checksums existed (content_hash is null); 1 = hashed. */
	receipt_version: number;
	/** Your own label for the receipt, e.g. an invoice number. */
	reference: string | null;
	target_vat_id: string;
	requester_vat_id: string | null;
	input: {
		company_name: string | null;
		company_street: string | null;
		company_zip: string | null;
		company_city: string | null;
	};
	result: {
		valid: boolean;
		name_match: MatchResult;
		street_match: MatchResult;
		zip_match: MatchResult;
		city_match: MatchResult;
		official_name: string | null;
		official_address: string | null;
	};
	bzst_request_id: string | null;
	issued_at: string;
	content_hash: string | null;
	source: "giltiq-issued";
}

export interface ListReceiptsOptions {
	/** Exact match on the reference you supplied at validation time. */
	reference?: string;
	/** Only receipts for this validated VAT ID. */
	target_vat_id?: string;
	/** 1 to 100, default 20. */
	limit?: number;
	/** `next_cursor` from the previous page. Opaque: do not construct it. */
	cursor?: string;
}

export interface ReceiptList {
	items: QualifiedConfirmationReceipt[];
	/** null when there are no more pages. */
	next_cursor: string | null;
}

export interface ReceiptVerification {
	receipt_id: string;
	receipt_version: number;
	issued_at: string;
	content_hash: string | null;
	integrity: "verified" | "mismatch" | "unhashed";
	/** Present only when you passed a content hash to verify against. */
	matches_supplied_hash?: boolean;
}

export interface ValidateOptions {
	/**
	 * Your own German VAT ID (DE + 9 digits). Required for qualified confirmations
	 * (§ 18e UStG): a missing or non-German value returns 400 INVALID_REQUESTER_VAT_ID.
	 */
	requester_vat_id?: string;
	company_name?: string;
	company_city?: string;
	company_zip?: string;
	company_street?: string;
	/** Your own label stored on the receipt, e.g. an invoice number (max 128 chars). */
	reference?: string;
	force_live?: boolean;
}

export interface UsageResult {
	plan: string;
	period: { start: string; end: string };
	requests: { used: number; remaining: number; limit: number };
}

export interface StatusResult {
	status: string;
	sources: {
		vies: { status: string };
		bzst: { status: string };
	};
	timestamp: string;
}

export interface ClaimStatusResult {
	status: "claimed" | "unclaimed";
	email_verified: boolean;
}

export interface ClaimOptions {
	/** Send the verification mail to this address now. Omit to just get a claim_url for a human. */
	email?: string;
	lang?: "de" | "en";
}

export interface ClaimResult {
	/** Short-lived (1h) link a human opens to enter and verify an email. */
	claim_url: string;
	expires_at: string;
	/** True whenever an email was supplied; deliberately does not reveal whether the address already has an account. */
	verification_sent: boolean;
}

export interface GiltiqError {
	code: string;
	message: string;
	request_id?: string;
	/** QUALIFIED_QUOTA_EXCEEDED: monthly qualified confirmation allowance. */
	limit?: number;
	/** QUALIFIED_QUOTA_EXCEEDED: confirmations already used this month. */
	used?: number;
	/** QUALIFIED_QUOTA_EXCEEDED: where to upgrade. */
	upgrade_url?: string;
}

export class GiltiqApiError extends Error {
	code: string;
	status: number;
	requestId?: string;
	limit?: number;
	used?: number;
	upgradeUrl?: string;

	constructor(status: number, error: GiltiqError) {
		super(error.message);
		this.name = "GiltiqApiError";
		this.code = error.code;
		this.status = status;
		this.requestId = error.request_id;
		this.limit = error.limit;
		this.used = error.used;
		this.upgradeUrl = error.upgrade_url;
	}
}

export class Giltiq {
	private apiKey: string;
	private baseUrl: string;
	private timeout: number;
	private retries: number;

	constructor(config: GiltiqConfig) {
		this.apiKey = config.apiKey;
		this.baseUrl = (config.baseUrl || "https://api.giltiq.de").replace(
			/\/$/,
			"",
		);
		this.timeout = config.timeout || 15000;
		this.retries = config.retries ?? 2;
	}

	async validate(
		vatId: string,
		options?: ValidateOptions,
	): Promise<ValidationResult> {
		const params = new URLSearchParams();
		if (options?.requester_vat_id)
			params.set("requester_vat_id", options.requester_vat_id);
		if (options?.company_name)
			params.set("company_name", options.company_name);
		if (options?.company_city)
			params.set("company_city", options.company_city);
		if (options?.company_zip) params.set("company_zip", options.company_zip);
		if (options?.company_street)
			params.set("company_street", options.company_street);
		if (options?.reference) params.set("reference", options.reference);
		if (options?.force_live) params.set("force_live", "true");

		const qs = params.toString();
		const url = `${this.baseUrl}/v1/validate/${encodeURIComponent(vatId)}${qs ? `?${qs}` : ""}`;
		return this.request<ValidationResult>(url);
	}

	async usage(): Promise<UsageResult> {
		return this.request<UsageResult>(`${this.baseUrl}/v1/usage`);
	}

	async status(): Promise<StatusResult> {
		return this.request<StatusResult>(`${this.baseUrl}/v1/status`);
	}

	/** Whether this account already has a verified email (GET /v1/account/claim). */
	async claimStatus(): Promise<ClaimStatusResult> {
		return this.request<ClaimStatusResult>(`${this.baseUrl}/v1/account/claim`);
	}

	/**
	 * Start the claim flow (POST /v1/account/claim) for an account created
	 * without an email. Required before checkout. Throws GiltiqApiError with
	 * code ALREADY_CLAIMED (409) if the account already has a verified email,
	 * and 429 after 3 starts per hour.
	 */
	async claim(options?: ClaimOptions): Promise<ClaimResult> {
		return this.request<ClaimResult>(`${this.baseUrl}/v1/account/claim`, 0, {
			method: "POST",
			body: JSON.stringify(options ?? {}),
		});
	}

	/**
	 * Retrieve a stored receipt (GET /v1/qualified-confirmations/{receipt_id}).
	 * Receipts belong to the account and survive key rotation.
	 */
	async getQualifiedConfirmation(
		receiptId: string,
	): Promise<QualifiedConfirmationReceipt> {
		return this.request<QualifiedConfirmationReceipt>(
			`${this.baseUrl}/v1/qualified-confirmations/${encodeURIComponent(receiptId)}`,
		);
	}

	/** List receipts, newest first (GET /v1/qualified-confirmations). */
	async listQualifiedConfirmations(
		options?: ListReceiptsOptions,
	): Promise<ReceiptList> {
		const params = new URLSearchParams();
		if (options?.reference) params.set("reference", options.reference);
		if (options?.target_vat_id)
			params.set("target_vat_id", options.target_vat_id);
		if (options?.limit !== undefined) params.set("limit", String(options.limit));
		if (options?.cursor) params.set("cursor", options.cursor);
		const qs = params.toString();
		return this.request<ReceiptList>(
			`${this.baseUrl}/v1/qualified-confirmations${qs ? `?${qs}` : ""}`,
		);
	}

	/**
	 * Check that a receipt is unaltered (GET /v1/qualified-confirmations/{receipt_id}/verify).
	 * Pass the hash printed on the receipt as `contentHash` (64 hex chars) to also
	 * confirm it matches.
	 */
	async verifyQualifiedConfirmation(
		receiptId: string,
		contentHash?: string,
	): Promise<ReceiptVerification> {
		const qs = contentHash
			? `?content_hash=${encodeURIComponent(contentHash)}`
			: "";
		return this.request<ReceiptVerification>(
			`${this.baseUrl}/v1/qualified-confirmations/${encodeURIComponent(receiptId)}/verify${qs}`,
		);
	}

	/**
	 * Download a receipt as a print-ready HTML page or a PDF
	 * (GET /v1/qualified-confirmations/{receipt_id}?format=html|pdf).
	 */
	async downloadQualifiedConfirmation(
		receiptId: string,
		format: "html" | "pdf",
	): Promise<ArrayBuffer> {
		return this.request<ArrayBuffer>(
			`${this.baseUrl}/v1/qualified-confirmations/${encodeURIComponent(receiptId)}?format=${format}`,
			0,
			undefined,
			"binary",
		);
	}

	private async request<T>(
		url: string,
		attempt = 0,
		init?: { method: string; body: string },
		responseType: "json" | "binary" = "json",
	): Promise<T> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeout);

		try {
			const res = await fetch(url, {
				method: init?.method ?? "GET",
				body: init?.body,
				headers: {
					"X-API-Key": this.apiKey,
					...(init ? { "Content-Type": "application/json" } : {}),
				},
				signal: controller.signal,
			});

			if (!res.ok) {
				const body = await res.json().catch(() => ({
					error: { code: "UNKNOWN", message: res.statusText },
				}));

				// Retry on 5xx
				if (res.status >= 500 && attempt < this.retries) {
					const delay = Math.min(1000 * 2 ** attempt, 10000);
					await new Promise((r) => setTimeout(r, delay));
					return this.request<T>(url, attempt + 1, init, responseType);
				}

				throw new GiltiqApiError(res.status, body.error);
			}

			if (responseType === "binary") return (await res.arrayBuffer()) as T;
			return (await res.json()) as T;
		} catch (error) {
			if (error instanceof GiltiqApiError) throw error;
			if (
				error instanceof DOMException &&
				error.name === "AbortError"
			) {
				if (attempt < this.retries) {
					return this.request<T>(url, attempt + 1, init, responseType);
				}
				throw new GiltiqApiError(0, {
					code: "TIMEOUT",
					message: "Request timed out",
				});
			}
			throw error;
		} finally {
			clearTimeout(timer);
		}
	}
}
