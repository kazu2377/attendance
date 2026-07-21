# Attend

訓練期間中の欠席・遅刻・早退・公欠を管理するNext.jsアプリです。生徒は届出と残日数を確認でき、管理者は生徒、訓練条件、コース、届出を管理できます。

## 必要環境

- Node.js `>=22.13.0`
- Supabase PostgreSQL
- 本番ホスティング: Vercel

## ローカル開発

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`には少なくとも次を設定します。

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `IP_HASH_SECRET`（32文字以上のランダム値）

Supabaseの秘密鍵と`IP_HASH_SECRET`はサーバー専用です。`NEXT_PUBLIC_`を付けず、ブラウザへ公開しないでください。

## コマンド

- `npm run dev`: Next.js開発サーバー
- `npm run build`: Vercelと同じNext.js本番ビルド
- `npm start`: Next.js本番サーバー
- `npm test`: worker互換ビルドと全自動テスト
- `npm run lint`: ESLint
- `npm run build:worker`: 既存のvinext/Cloudflare Worker互換ビルド

## Vercelへの公開

1. GitリポジトリをVercelへ接続し、Framework Presetを`Next.js`にします。
2. ProductionとPreviewへ`.env.example`記載の環境変数を登録します。
3. Previewでログイン、権限境界、訓練条件変更、届出集計を確認します。
4. Supabaseマイグレーションを番号順に適用してからProductionへ昇格します。

Vercelでは`x-vercel-forwarded-for`を使い、ログイン回数制限をSupabaseで共有します。`IP_HASH_SECRET`が本番で未設定の場合、IPの生値を保存しないためログイン処理は安全側に停止します。

## データベース

SQLは[`supabase/migrations`](./supabase/migrations)にあります。新しい環境ではファイル名順に適用してください。本番適用前にはバックアップを取得し、Previewと分離した環境で検証してください。

認証はSupabase Authではなく独自テーブル方式です。Supabaseへの接続はRoute HandlerとServer Componentだけから行います。

## 仕様と進捗

- [`SPEC.md`](./SPEC.md): 要件とデータ設計
- [`TASK.md`](./TASK.md): 実装状況と本番前チェック
