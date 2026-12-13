# AI Tag Suggestions

Suggest tags for the note that you are editing. The plugin finds key terms and proper nouns. You can review the suggestions before you add them to the note's YAML frontmatter.

![Review English tag suggestions and add selected tags to a note](images/ai-tag-suggestion-demo.gif)

## Features

- Suggest key terms and proper nouns, such as people, organizations, products, and places.
- Use tags from your vault as context for similar terms.
- Review and select suggestions before adding them.
- Add selected tags to the YAML `tags` field.
- Edit the system prompt and choose the maximum number of suggestions.
- Use Japanese or English based on Obsidian's display language.

## Requirements

- Obsidian 1.13.0 or later.
- An API provider with an OpenAI-compatible Chat Completions endpoint.
- An API key for that provider.

## Setup

1. Install **AI Tag Suggestions** from Obsidian Community Plugins, or copy `main.js`, `manifest.json`, and `styles.css` (if present) into `.obsidian/plugins/ai-tag-suggestion/`.
2. Enable the plugin in **Settings → Community plugins**.
3. Open **Settings → AI Tag Suggestions**.
4. Set the API URL and model.
5. Select the API key from Obsidian Secret Storage.

## Use

1. Open a note.
2. Run **Suggest tags for current note** from the Command Palette.
3. Review the suggestions. Clear any tag that you do not want.
4. Select **Add selected tags**.

The plugin adds selected tags to the note's YAML `tags` field. It keeps existing tags and note text.

## Privacy and API costs

When you run the command, the plugin sends the current note's full text and the list of tags in your vault to the API endpoint that you configured. The plugin uses this data to request tag suggestions. Check the provider's data and privacy terms before use. Your API provider may charge fees. The plugin does not send data until you run the command.

The API key is stored in Obsidian Secret Storage. The plugin stores only the key's name in its settings.

## Development

```sh
npm install
npm run dev
```

Use `npm run build` to create a production build. Use `npm test` to run the unit tests.

## License

[MIT](LICENSE)

---

# AI Tag Suggestions（日本語）

編集中のノートから重要語と固有名詞を抽出し、タグを提案します。追加する前に候補を確認できます。

## 主な機能

- 重要語と、人名・組織名・製品名・地名などの固有名詞を提案します。
- Vault内のタグを参照し、類似するタグを探します。
- 追加前に候補を選択できます。
- 選択したタグをYAMLフロントマターの`tags`項目に追加します。
- システムプロンプトと候補数を設定できます。
- Obsidianの表示言語に合わせて日本語または英語で表示します。

## 必要なもの

- Obsidian 1.13.0以降
- OpenAI互換のChat Completions API
- APIキー

## 設定

1. Community Pluginsから**AI Tag Suggestions**をインストールします。または、`main.js`、`manifest.json`、（存在する場合）`styles.css`を`.obsidian/plugins/ai-tag-suggestion/`へコピーします。
2. **設定 → コミュニティプラグイン**でプラグインを有効にします。
3. **設定 → AI Tag Suggestions**を開きます。
4. API URLとモデルを設定します。
5. Obsidian Secret StorageからAPIキーを選択します。

## 使い方

1. ノートを開きます。
2. コマンドパレットから**現在のノートにタグ候補を提案**を実行します。
3. 候補を確認し、追加しないタグの選択を解除します。
4. **選択したタグを追加**を選びます。

選択したタグをYAMLフロントマターの`tags`項目に追加します。既存タグと本文は維持します。

## プライバシーとAPI利用料

コマンドを実行すると、現在のノート全文とVault内のタグ一覧を設定したAPIエンドポイントへ送信します。送信データはタグ候補の生成に使われます。利用前にAPI提供元のデータ利用方針を確認してください。API利用料が発生する場合があります。コマンドを実行するまでデータは送信しません。

APIキーはObsidian Secret Storageに保存します。プラグイン設定にはキーの登録名だけを保存します。

## 開発

```sh
npm install
npm run dev
```

`npm run build`で本番用ビルドを作成します。`npm test`でユニットテストを実行します。

## ライセンス

[MIT](LICENSE)
