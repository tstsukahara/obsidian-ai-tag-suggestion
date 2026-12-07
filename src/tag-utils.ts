export type TagKind = "concept" | "proper_noun";

export interface TagCandidate {
	tag: string;
	kind: TagKind;
	reason: string;
}

/** Convert a phrase into an Obsidian-friendly tag while retaining its language and spelling. */
export function normalizeTag(value: string): string {
	return value
		.trim()
		.replace(/^#+/, "")
		.trim()
		.replace(/\s+/gu, "-")
		.replace(/,+/gu, "-")
		.replace(/^-+|-+$/gu, "");
}

export function tagKey(value: string): string {
	return normalizeTag(value).normalize("NFC").replace(/-/gu, "").toLocaleLowerCase();
}

export function normalizeCandidates(
	items: unknown,
	excludedTags: string[],
	maxTags: number,
): TagCandidate[] {
	if (!Array.isArray(items)) return [];

	const excluded = new Set(excludedTags.map(tagKey));
	const seen = new Set<string>();
	const result: TagCandidate[] = [];

	for (const item of items) {
		if (!item || typeof item !== "object") continue;
		const candidate = item as Record<string, unknown>;
		if (typeof candidate.tag !== "string") continue;
		const tag = normalizeTag(candidate.tag);
		const key = tagKey(tag);
		if (!tag || excluded.has(key) || seen.has(key)) continue;
		if (candidate.kind !== "concept" && candidate.kind !== "proper_noun") continue;

		seen.add(key);
		result.push({
			tag,
			kind: candidate.kind,
			reason: typeof candidate.reason === "string" ? candidate.reason.trim() : "",
		});
		if (result.length >= maxTags) break;
	}

	return result;
}

export function existingTagList(value: unknown): string[] {
	if (value === undefined || value === null) return [];
	if (typeof value === "string") return [value];
	if (Array.isArray(value) && value.every((tag) => typeof tag === "string")) {
		return value;
	}
	throw new Error("The YAML frontmatter tags field must be a string or an array of strings.");
}
