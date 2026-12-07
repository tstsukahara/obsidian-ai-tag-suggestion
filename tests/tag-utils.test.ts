import assert from "node:assert/strict";
import test from "node:test";
import { existingTagList, normalizeCandidates, normalizeTag } from "../src/tag-utils.ts";

test("normalizes tags while retaining Japanese and proper-name spelling", () => {
	assert.equal(normalizeTag("  #生成 AI  "), "生成-AI");
	assert.equal(normalizeTag("##東京大学"), "東京大学");
});

test("filters malformed, duplicate, existing, and over-limit suggestions", () => {
	const candidates = normalizeCandidates([
		{ tag: "Obsidian", kind: "proper_noun", reason: "製品名" },
		{ tag: "生成AI", kind: "concept", reason: "概念" },
		{ tag: "生成 AI", kind: "concept", reason: "重複" },
		{ tag: "OpenAI", kind: "proper_noun", reason: "組織名" },
		{ tag: "", kind: "concept" },
		{ tag: "不正", kind: "other" },
	], ["obsidian"], 2);
	assert.deepEqual(candidates.map(({ tag }) => tag), ["生成AI", "OpenAI"]);
});

test("reads supported frontmatter tags and rejects malformed values", () => {
	assert.deepEqual(existingTagList(undefined), []);
	assert.deepEqual(existingTagList("memo"), ["memo"]);
	assert.deepEqual(existingTagList(["memo", "東京"]), ["memo", "東京"]);
	assert.throws(() => existingTagList({ unexpected: true }), /must be a string or an array of strings/);
});

test("excludes the note basename before applying the suggestion limit", () => {
	const candidates = normalizeCandidates([
		{ tag: "#ガイド-AI", kind: "concept" },
		{ tag: "ガイドAI活用", kind: "concept" },
	], ["ガイド ai"], 1);

	assert.deepEqual(candidates.map(({ tag }) => tag), ["ガイドAI活用"]);
});
