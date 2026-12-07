# AGENTS.md

## リリース

- リリース番号を更新するときは、`manifest.json`、`package.json`、`package-lock.json` の番号を一致させること。
- 新規PRを作成するときは、リリースバージョンを1つインクリメントし、`manifest.json`、`package.json`、`package-lock.json` の番号を一致させること。
- PR を作成するときは、その番号を含むリリース用 ZIP も作成し、PR に含めること。
- PR のマージ後は、`manifest.json` の番号と完全に一致するタグ名（`v` なし）で GitHub Release を公開し、同じ番号の ZIP を添付すること。
- GitHub Release のリリースノートは英語で記載すること。
