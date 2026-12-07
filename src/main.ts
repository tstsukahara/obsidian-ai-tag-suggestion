import {
	App,
	getAllTags,
	MarkdownView,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	SecretComponent,
	Setting,
	TFile,
	getLanguage,
	requestUrl,
} from "obsidian";
import type { SettingDefinitionItem } from "obsidian";
import { existingTagList, normalizeCandidates, tagKey, type TagCandidate } from "./tag-utils";

interface PluginSettings {
	apiUrl: string;
	model: string;
	secretName: string;
	maxTags: number;
	systemPrompt: string;
}

const DEFAULT_SYSTEM_PROMPT_JA = [
	"あなたはObsidianノートのタグ候補を抽出するアシスタントです。",
	"本文に実際に現れる重要な概念・技術用語と、人物名・組織名・製品名・地名などの固有名詞を抽出してください。",
	"本文にない語をむやみに推測しないでください。ただし既存タグ一覧にある語と同義・類義のタグがノートの主要テーマに合う場合は、その既存タグの表記を候補にして構いません。",
	"一般語でもノートの主要テーマを表すなら候補にしてください。ジャンル名・分野名（例: 小説、短歌、心理学）を一般的という理由だけで除外しないでください。",
	"既存タグ一覧から無関係なタグを機械的に選ばず、ノートの主題との関連性を優先してください。",
	"表記は本文または既存タグ一覧の形を保ってください。少数の有用な候補を返してください。",
].join("\n");

const DEFAULT_SYSTEM_PROMPT_EN = [
	"You extract tag suggestions from Obsidian notes.",
	"Select important concepts and technical terms that appear in the note. Also select proper nouns, such as people, organizations, products, and places.",
	"Do not guess terms that do not appear in the note. You may suggest an existing vault tag when it is a synonym or a similar term that fits the note's main topic.",
	"Suggest general words when they describe the note's main topic. Do not exclude genres or fields only because they are general words. Examples include novel, tanka, and psychology.",
	"Do not select unrelated vault tags. Prefer terms that match the note's subject.",
	"Keep the spelling from the note or the existing vault tags. Return a small set of useful suggestions.",
].join("\n");

type Locale = "en" | "ja";
function getLocale(): Locale { return getLanguage().toLowerCase().startsWith("ja") ? "ja" : "en"; }
function defaultPrompt(locale: Locale): string { return locale === "ja" ? DEFAULT_SYSTEM_PROMPT_JA : DEFAULT_SYSTEM_PROMPT_EN; }

const TEXT = {
	en: {
		command: "Suggest tags for current note", emptyNote: "The note is empty.", emptyPrompt: "The system prompt is empty. Edit it or restore the default in settings.",
		selectKey: "Select an API key in settings.", missingKey: "The API key was not found in Obsidian Secret Storage.", missingApi: "Set the API URL and model in settings.",
		working: "Extracting tags from key terms and proper nouns…", switched: "The active note changed during processing. The operation was cancelled.", noCandidates: "There are no new tag suggestions.",
		failed: "Could not extract tag suggestions:", added: (n: number) => `Added ${n} tag(s) to YAML frontmatter.`, alreadyAdded: "The selected tags are already present.", switchedBeforeSave: "The active note changed.", addFailed: "Could not add tags:",
		previewTitle: "Review tag suggestions", previewDesc: "Select the tags to add to YAML frontmatter.", properNoun: "Proper noun", concept: "Key term", cancel: "Cancel", addSelected: "Add selected tags", addMore: "Add more suggestions", loadingMore: "Getting more suggestions…",
		heading: "AI Tag Suggestions", privacy: "The current note and vault tag list are sent to the configured API provider.", apiUrl: "API URL", apiUrlDesc: "OpenAI-compatible Chat Completions endpoint", model: "Model", apiKey: "API key", secretDesc: "Select a key from Obsidian Secret Storage. The key is not saved in plugin settings.",
		prompt: "System prompt", promptDesc: "Edit the tag selection rules. The JSON output instruction is added automatically.", reset: "Restore default prompt", resetDesc: "Restore the default rules for the current Obsidian language.", resetButton: "Restore default", maxTags: "Maximum suggestions",
	},
	ja: {
		command: "現在のノートにタグ候補を提案", emptyNote: "ノート本文が空です。", emptyPrompt: "システムプロンプトが空です。設定で編集するか初期値に戻してください。", selectKey: "設定でAPIキーを選択してください。", missingKey: "設定したAPIキーがObsidian Secret Storageに見つかりません。", missingApi: "API URLとモデルを設定してください。",
		working: "重要語と固有名詞からタグ候補を抽出しています…", switched: "処理中にアクティブなノートが切り替わったため、中止しました。", noCandidates: "追加できるタグ候補がありませんでした。", failed: "タグ候補の抽出に失敗しました:", added: (n: number) => `${n}件のタグをYAMLフロントマターに追加しました。`, alreadyAdded: "選択したタグはすでに登録されています。", switchedBeforeSave: "アクティブなノートが切り替わりました。", addFailed: "タグを追加できませんでした:",
		previewTitle: "タグ候補を確認", previewDesc: "YAMLフロントマターに追加するタグを選択してください。", properNoun: "固有名詞", concept: "重要語", cancel: "キャンセル", addSelected: "選択したタグを追加", addMore: "候補を追加する", loadingMore: "候補を取得中…", heading: "AI Tag Suggestions", privacy: "現在のノートとVault内のタグ一覧を設定したAPI提供元へ送信します。", apiUrl: "API URL", apiUrlDesc: "OpenAI互換のChat Completionsエンドポイント", model: "モデル", apiKey: "APIキー", secretDesc: "Obsidian Secret Storageからキーを選択します。キー自体はプラグイン設定に保存しません。",
		prompt: "システムプロンプト", promptDesc: "タグ候補を抽出するルールを編集します。JSON出力形式の指示は自動で付加されます。", reset: "システムプロンプトを初期値に戻す", resetDesc: "Obsidianの表示言語に合わせた標準の抽出ルールに戻します。", resetButton: "初期値に戻す", maxTags: "最大候補数",
	},
} as const;
function t(key: keyof typeof TEXT.en): typeof TEXT.en[keyof typeof TEXT.en] { return TEXT[getLocale()][key] as typeof TEXT.en[keyof typeof TEXT.en]; }

const OUTPUT_FORMAT_INSTRUCTION = `Return only a JSON object in this format: {"tags":[{"tag":"tag","kind":"concept or proper_noun","reason":"reason"}]}.`;

const DEFAULT_SETTINGS: PluginSettings = {
	apiUrl: "https://api.openai.com/v1/chat/completions",
	model: "gpt-6-luna",
	secretName: "",
	maxTags: 6,
	systemPrompt: DEFAULT_SYSTEM_PROMPT_EN,
};

interface ChatCompletionResponse {
	choices?: Array<{ message?: { content?: string | null } }>;
	error?: { message?: string };
}

export default class AiTagSuggestionsPlugin extends Plugin {
	settings: PluginSettings = DEFAULT_SETTINGS;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new AiTagSettingTab(this.app, this));
		this.addCommand({
			id: "suggest-tags-for-current-note",
			name: TEXT[getLocale()].command,
			checkCallback: (checking) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				if (!view || !(view.file instanceof TFile)) return false;
				if (!checking) void this.suggestTags(view);
				return true;
			},
		});
	}

	async loadSettings(): Promise<void> {
		const saved = await this.loadData() as Partial<PluginSettings> | null;
		this.settings = { ...DEFAULT_SETTINGS, ...saved };
		if (!Number.isInteger(this.settings.maxTags) || this.settings.maxTags < 1 || this.settings.maxTags > 30) {
			this.settings.maxTags = DEFAULT_SETTINGS.maxTags;
		}
		if (typeof saved?.systemPrompt !== "string") {
			this.settings.systemPrompt = defaultPrompt(getLocale());
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private async suggestTags(view: MarkdownView): Promise<void> {
		const file = view.file;
		if (!file) return;
		const body = view.editor.getValue();
		if (!body.trim()) {
			new Notice(t("emptyNote") as string);
			return;
		}
		if (!this.settings.systemPrompt.trim()) {
			new Notice(t("emptyPrompt") as string);
			return;
		}
		if (!this.settings.secretName) {
			new Notice(t("selectKey") as string);
			return;
		}

		const apiKey = this.app.secretStorage.getSecret(this.settings.secretName);
		if (!apiKey) {
			new Notice(t("missingKey") as string);
			return;
		}
		if (!this.settings.apiUrl.trim() || !this.settings.model.trim()) {
			new Notice(t("missingApi") as string);
			return;
		}

		const isCurrentNote = () =>
			this.app.workspace.getActiveViewOfType(MarkdownView) === view && view.file === file;
		new Notice(t("working") as string);
		try {
			const candidates = await this.extractCandidates(body, apiKey, file, this.settings.maxTags);
			if (!isCurrentNote()) {
				new Notice(t("switched") as string);
				return;
			}
			if (candidates.length === 0) {
				new Notice(t("noCandidates") as string);
				return;
			}
			new TagPreviewModal(
				this.app,
				candidates,
				isCurrentNote,
				(shownTags) => this.extractCandidates(view.editor.getValue(), apiKey, file, 5, shownTags),
				(selected) => this.applyTags(view, file, selected),
			).open();
		} catch (error) {
			console.error("AI Tag Suggestions: failed to extract tags", error);
			new Notice(`${t("failed") as string} ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	private async extractCandidates(
		body: string,
		apiKey: string,
		file: TFile,
		limit: number,
		shownTags: string[] = [],
	): Promise<TagCandidate[]> {
		const model = this.settings.model.trim();
		const isGpt6Model = /^gpt-6(?:[.-]|$)/iu.test(model);
		const vaultTags = this.collectVaultTags();
		const fileCache = this.app.metadataCache.getFileCache(file);
		const currentTags = fileCache ? getAllTags(fileCache) ?? [] : [];
		const suggestionInstruction = shownTags.length
			? `Return ${limit} new suggestions if possible.\n\nSuggestions already shown (do not repeat):\n${JSON.stringify(shownTags)}`
			: `Return up to ${limit} suggestions.`;
		const response = await requestUrl({
			url: this.settings.apiUrl.trim(),
			method: "POST",
			throw: false,
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model,
				...(isGpt6Model ? { reasoning_effort: "low" } : { temperature: 0.2 }),
				response_format: { type: "json_object" },
				messages: [
					{
						role: "system",
						content: `${this.settings.systemPrompt.trim()}\n\n${OUTPUT_FORMAT_INSTRUCTION}`,
					},
					{
						role: "user",
						content: `${suggestionInstruction}\n\nExisting tags in the vault (for consistent spelling and similar terms):\n${JSON.stringify(vaultTags)}\n\nTags already on this note (do not suggest duplicates):\n${JSON.stringify(currentTags)}\n\nNote text:\n${body}`,
					},
				],
			}),
		});

		if (response.status < 200 || response.status >= 300) {
			const detail = (response.json as ChatCompletionResponse | undefined)?.error?.message;
			throw new Error(detail || `The API returned HTTP ${response.status}.`);
		}

		const payload = response.json as ChatCompletionResponse;
		const content = payload.choices?.[0]?.message?.content;
		if (!content) throw new Error("The API response contains no suggestion data.");

		let parsed: unknown;
		try {
			parsed = JSON.parse(content);
		} catch {
			throw new Error("The API response could not be parsed as JSON.");
		}
		if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { tags?: unknown }).tags)) {
			throw new Error("The API response does not contain a tags array.");
		}

		return normalizeCandidates((parsed as { tags: unknown[] }).tags, [file.basename, ...currentTags, ...shownTags], limit);
	}

	private collectVaultTags(): string[] {
		const tags = new Map<string, string>();
		for (const note of this.app.vault.getMarkdownFiles()) {
			const cache = this.app.metadataCache.getFileCache(note);
			if (!cache) continue;
			for (const rawTag of getAllTags(cache) ?? []) {
				const tag = rawTag.replace(/^#+/u, "").trim();
				const key = tagKey(tag);
				if (tag && !tags.has(key)) tags.set(key, tag);
			}
		}
		return [...tags.values()].sort((a, b) => a.localeCompare(b));
	}

	private async applyTags(view: MarkdownView, file: TFile, candidates: TagCandidate[]): Promise<void> {
		if (!candidates.length) return;
		try {
			// Commit unsaved editor text before FileManager updates its frontmatter.
			await view.save();
		if (view.file !== file) throw new Error(t("switchedBeforeSave") as string);
			const selectedKeys = new Set(candidates.map((candidate) => tagKey(candidate.tag)));
			let added = 0;
			await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
				const frontmatterData = frontmatter as Record<string, unknown>;
				const current = existingTagList(frontmatterData.tags);
				const keys = new Set(current.map(tagKey));
				for (const candidate of candidates) {
					if (!selectedKeys.has(tagKey(candidate.tag)) || keys.has(tagKey(candidate.tag))) continue;
					current.push(candidate.tag);
					keys.add(tagKey(candidate.tag));
					added++;
				}
				frontmatterData.tags = current;
			});
			new Notice(added ? (TEXT[getLocale()].added(added)) : t("alreadyAdded") as string);
		} catch (error) {
			console.error("AI Tag Suggestions: failed to update frontmatter", error);
			new Notice(`${t("addFailed") as string} ${error instanceof Error ? error.message : String(error)}`);
		}
	}

}

class TagPreviewModal extends Modal {
	private readonly selected = new Set<string>();
	private closed = false;

	constructor(
		app: App,
		private readonly candidates: TagCandidate[],
		private readonly isCurrentNote: () => boolean,
		private readonly onAddMore: (shownTags: string[]) => Promise<TagCandidate[]>,
		private readonly onApply: (selected: TagCandidate[]) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.createEl("h2", { text: t("previewTitle") as string });
		contentEl.createEl("p", { text: t("previewDesc") as string });

		const list = contentEl.createDiv({ cls: "ai-tag-candidate-list" });
		this.appendRows(list, this.candidates);

		const actions = contentEl.createDiv({ cls: "modal-button-container" });
		const more = actions.createEl("button", { text: t("addMore") as string });
		more.addEventListener("click", () => void this.addMore(list, more));
		const cancel = actions.createEl("button", { text: t("cancel") as string });
		cancel.addEventListener("click", () => this.close());
		const apply = actions.createEl("button", { text: t("addSelected") as string, cls: "mod-cta" });
		apply.addEventListener("click", () => {
			const selected = this.candidates.filter((candidate) => this.selected.has(candidate.tag));
			this.close();
			void this.onApply(selected);
		});
	}

	private async addMore(list: HTMLElement, button: HTMLButtonElement): Promise<void> {
		if (button.disabled || this.closed) return;
		if (!this.isCurrentNote()) {
			new Notice(t("switched") as string);
			return;
		}

		button.disabled = true;
		button.setText(t("loadingMore") as string);
		try {
			const candidates = await this.onAddMore(this.candidates.map(({ tag }) => tag));
			if (this.closed) return;
			if (!this.isCurrentNote()) {
				new Notice(t("switched") as string);
				return;
			}
			if (candidates.length === 0) {
				new Notice(t("noCandidates") as string);
				return;
			}
			this.candidates.push(...candidates);
			this.appendRows(list, candidates);
		} catch (error) {
			if (this.closed) return;
			console.error("AI Tag Suggestions: failed to extract additional tags", error);
			new Notice(`${t("failed") as string} ${error instanceof Error ? error.message : String(error)}`);
		} finally {
			button.disabled = false;
			button.setText(t("addMore") as string);
		}
	}

	private appendRows(list: HTMLElement, candidates: TagCandidate[]): void {
		for (const candidate of candidates) {
			const row = list.createEl("label", { cls: "ai-tag-candidate" });
			const checkbox = row.createEl("input", { type: "checkbox" });
			checkbox.checked = true;
			this.selected.add(candidate.tag);
			checkbox.addEventListener("change", () => {
				if (checkbox.checked) this.selected.add(candidate.tag);
				else this.selected.delete(candidate.tag);
			});
			const details = row.createSpan();
			details.createEl("strong", { text: `#${candidate.tag}` });
			details.createEl("small", { text: ` ${candidate.kind === "proper_noun" ? t("properNoun") as string : t("concept") as string}${candidate.reason ? ` ${candidate.reason}` : ""}` });
		}
	}

	onClose(): void {
		this.closed = true;
		this.contentEl.empty();
	}
}

class AiTagSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly plugin: AiTagSuggestionsPlugin) {
		super(app, plugin);
	}

	/** Used by Obsidian 1.13.0 and newer. Keep display() below for 1.11.4. */
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: "group",
				heading: t("heading") as string,
				items: [
					{
						name: t("privacy") as string,
						render: (setting) => {
							setting.setName(t("privacy") as string);
						},
					},
					{
						name: t("apiUrl") as string,
						desc: t("apiUrlDesc") as string,
						aliases: ["endpoint", "URL"],
						control: { type: "text", key: "apiUrl", defaultValue: DEFAULT_SETTINGS.apiUrl },
					},
					{
						name: t("model") as string,
						control: { type: "text", key: "model", defaultValue: DEFAULT_SETTINGS.model },
					},
					{
						name: t("apiKey") as string,
						desc: t("secretDesc") as string,
						render: (setting) => {
							setting.setName(t("apiKey") as string).setDesc(t("secretDesc") as string);
							setting.addComponent((element) => new SecretComponent(this.app, element)
								.setValue(this.plugin.settings.secretName)
								.onChange(async (value) => {
									this.plugin.settings.secretName = value ?? "";
									await this.plugin.saveSettings();
								}));
						},
					},
					{
						name: t("prompt") as string,
						desc: t("promptDesc") as string,
						aliases: ["system prompt", "指示"],
						control: { type: "textarea", key: "systemPrompt", defaultValue: defaultPrompt(getLocale()), rows: 12 },
					},
					{
						name: t("reset") as string,
						desc: t("resetDesc") as string,
						render: (setting) => {
							setting.setName(t("reset") as string).setDesc(t("resetDesc") as string);
							setting.addButton((button) => button
								.setButtonText(t("resetButton") as string)
								.onClick(async () => {
									this.plugin.settings.systemPrompt = defaultPrompt(getLocale());
									await this.plugin.saveSettings();
									this.update();
								}));
						},
					},
					{
						name: t("maxTags") as string,
						control: {
							type: "number",
							key: "maxTags",
							defaultValue: DEFAULT_SETTINGS.maxTags,
							min: 1,
							max: 30,
							step: 1,
							validate: (value) => Number.isInteger(value) && value >= 1 && value <= 30 ? undefined : (t("maxTags") as string),
						},
					},
				],
			},
		];
	}

	getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		(this.plugin.settings as unknown as Record<string, unknown>)[key] = value;
		await this.plugin.saveSettings();
	}

	// Obsidian versions before 1.13.0 use this imperative settings UI.
	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		new Setting(containerEl)
			.setName(t("heading") as string)
			.setHeading();
		containerEl.createEl("p", { text: t("privacy") as string });

		new Setting(containerEl)
			.setName(t("apiUrl") as string)
			.setDesc(t("apiUrlDesc") as string)
			.addText((text) => text
				.setPlaceholder(DEFAULT_SETTINGS.apiUrl)
				.setValue(this.plugin.settings.apiUrl)
				.onChange(async (value) => {
					this.plugin.settings.apiUrl = value.trim();
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName(t("model") as string)
			.addText((text) => text
				.setPlaceholder(DEFAULT_SETTINGS.model)
				.setValue(this.plugin.settings.model)
				.onChange(async (value) => {
					this.plugin.settings.model = value.trim();
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName(t("apiKey") as string)
			.setDesc(t("secretDesc") as string)
			.addComponent((element) => new SecretComponent(this.app, element)
				.setValue(this.plugin.settings.secretName)
				.onChange(async (value) => {
					this.plugin.settings.secretName = value ?? "";
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName(t("prompt") as string)
			.setDesc(t("promptDesc") as string)
			.addTextArea((text) => {
				text.inputEl.rows = 12;
				text.inputEl.addClass("ai-tag-system-prompt");
				text.setValue(this.plugin.settings.systemPrompt);
				text.onChange(async (value) => {
					this.plugin.settings.systemPrompt = value;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t("reset") as string)
			.setDesc(t("resetDesc") as string)
			.addButton((button) => button
				.setButtonText(t("resetButton") as string)
				.onClick(async () => {
					this.plugin.settings.systemPrompt = defaultPrompt(getLocale());
					await this.plugin.saveSettings();
					this.display();
				}));

		new Setting(containerEl)
			.setName(t("maxTags") as string)
			.addText((text) => text
				.setPlaceholder(String(DEFAULT_SETTINGS.maxTags))
				.setValue(String(this.plugin.settings.maxTags))
				.onChange(async (value) => {
					const count = Number.parseInt(value, 10);
					if (Number.isInteger(count) && count >= 1 && count <= 30) {
						this.plugin.settings.maxTags = count;
						await this.plugin.saveSettings();
					}
				}));
	}
}
