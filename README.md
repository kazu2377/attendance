# Attend

職業訓練校向けの欠席管理システムです。受講生は欠席・遅刻・早退・公欠を届け出て、欠席状況や退校基準までの残り日数を確認できます。管理者は受講生、コース、訓練条件、届出、欠席警告への対応履歴を一元管理できます。

本番構成は **Next.js + Vercel + Supabase PostgreSQL** を前提としています。認証・認可、欠席集計、管理操作はサーバー側で確定し、ブラウザからSupabaseへ直接接続しない設計です。

このプロジェクトは[MIT License](./LICENSE)で公開しているオープンソースソフトウェアです。学校、職業訓練、研修などの用途に合わせて、自由に利用・改変・再配布できます。

## OSSとしての利用

Attendはセルフホスト型のWebアプリケーションです。このリポジトリ自体がホスティングサービスを提供するものではないため、利用者がSupabaseとVercelなどの実行環境を用意して運用します。

- 個人・法人、営利・非営利を問わず利用できます。
- Forkして、組織固有のコース、欠席基準、届出項目、デザインへ変更できます。
- 導入事例、バグ報告、機能提案、ドキュメント改善、Pull Requestを歓迎します。
- MIT Licenseの条件に従い、著作権表示とライセンス文を残してください。

現在の欠席換算や警告基準は、日本の職業訓練校を想定した実装例です。各組織の規程、契約、個人情報保護方針、適用法令を確認し、必要に応じて変更してください。ソフトウェアは現状有姿で提供され、特定組織の制度への適合や無停止運用を保証するものではありません。

## デモサイト

[Attendのサンプルサイトを開く](https://attendance-kale03rt8-jtths474-3797s-projects.vercel.app/login)

管理者と受講生、それぞれの画面を次のデモアカウントで確認できます。

| 権限 | ID | パスワード |
| --- | --- | --- |
| 管理者 | `ADMIN-001` | `admin-demo-2026` |
| 受講生 | `ST-2026-0142` | `vfyWCBiU3KG3tyD` |

> [!WARNING]
> 公開デモ環境です。実在する氏名、学籍情報、連絡先、健康情報などの個人情報や、ほかのサービスで使用しているパスワードは入力しないでください。管理者アカウントでもログインできますが、届出の修正・取消・公欠確認・訓練条件変更は現在デモ表示です。デモ用の固定アカウントとパスワードは、本番環境では必ず削除または無効化してください。

## システム概要

### 受講生向け機能

- 学籍番号とパスワードによるログイン
- 初回ログイン時のパスワード強制変更
- 訓練コース、訓練期間、欠席上限、実欠席日数、判定用欠席日数、残り日数・時限の確認
- 欠席・遅刻・早退・公欠の新規届出
- 対象時限の複数選択と提出前の欠席換算プレビュー
- 自分の届出履歴の閲覧、キーワード検索、区分フィルター
- 欠席率5%・10%・15%・20%相当の段階的な注意表示

受講生が提出した届出は本人から変更・削除できません。修正や取消が必要な場合は、管理者が理由を記録したうえで操作します。

### 管理者向け機能

- 未確認届出、要注意者、退校ライン到達者の集計
- 全届出の検索、絞り込み、ページング
- 通常届出の確認、公欠の承認・却下、届出の修正・取消
- 受講生の登録と、初期パスワード・訓練条件の同時設定
- 利用停止・修了・退校、権限変更、パスワード再設定
- コースの登録・変更・利用停止・再開
- 登録済み受講生のコース、訓練期間、欠席上限の変更
- 欠席率5%・10%・15%・20%到達時の対応完了／再オープンと対応メモの記録
- 管理操作、ログイン失敗、ログアウト、認可拒否などの監査履歴の確認

### 欠席の計算ルール

通常の訓練日は1日6時限として扱います。

| 1日の欠席時限数 | 実欠席日数への換算 |
| ---: | ---: |
| 0時限 | 0日 |
| 1〜3時限 | 0.5日 |
| 4〜6時限 | 1.0日 |
| 公欠 | 0日 |

- 欠席・遅刻・早退は、同じ日の欠けた時限を重複なしで合算します。
- 判定用欠席日数は `ceil(実欠席日数)` で、画面上の参考値として表示します。
- 退校ラインは `実欠席日数 >= 個人別の欠席上限日数` で判定します。切り上げ前の実欠席日数を使用します。
- 届出可能日は、原則として過去90日から未来30日まで、かつ本人の訓練期間内です。
- 同一日・同一時限の重複届出はデータベース側でも拒否します。

## 画面と権限

| パス | 対象 | 内容 |
| --- | --- | --- |
| `/login` | 未ログイン | ログイン |
| `/password/change` | 初期パスワード変更対象者 | パスワード変更 |
| `/dashboard` | 受講生 | 欠席状況、残り日数、警告段階の確認 |
| `/reports/new` | 受講生 | 届出の新規作成 |
| `/history` | 受講生 | 本人の届出履歴 |
| `/admin` | 管理者 | 届出、受講生、コース、警告対応、監査履歴の管理 |

画面はServer Componentを基本とし、各ルートでセッションとデータベース上の最新ロールを検証します。フォーム、確認ダイアログ、検索などブラウザ操作が必要な箇所だけClient Componentを使用しています。

## アーキテクチャ

```text
Browser
  ├─ Next.js Server Components（画面、ルート保護、データ取得）
  └─ Next.js Route Handlers（認証、届出、管理操作）
         │
         ├─ サーバー側の認証・認可・入力検証
         └─ Supabase server client（秘密鍵はサーバー専用）
                │
                └─ PostgreSQL
                     ├─ テーブル / ビュー / 制約
                     ├─ SECURITY DEFINER RPC
                     └─ トランザクション / 監査ログ
```

管理操作や複数テーブルにまたがる更新はPostgreSQL関数へ集約しています。RPC内でも実行者が有効な管理者かを再確認し、届出修正、ユーザー状態変更、パスワード変更などをトランザクションとして処理します。

### 主なデータ

- `app_users`: ユーザー、ロール、利用状態、パスワードハッシュ、資格情報世代
- `app_sessions`: ハッシュ化したセッショントークン、有効期限、失効状態
- `training_courses`: コースの標準期間・欠席上限
- `training_enrollments`: 受講生ごとの訓練期間・欠席上限
- `attendance_reports` / `attendance_report_periods`: 届出と対象時限
- `attendance_report_revisions`: 届出修正前後の履歴
- `attendance_intervention_events`: 欠席警告への追記型対応履歴
- `audit_logs`: 管理操作とセキュリティイベント
- `login_rate_limits`: IP単位の共有ログインレート制限
- 集計ビュー: 日別欠席、訓練期間サマリー、警告段階と対応状況

スキーマの正本は [`supabase/migrations`](./supabase/migrations) のSQLです。

## 技術スタック

| 分類 | 技術 | 用途 |
| --- | --- | --- |
| フレームワーク | Next.js 16（App Router） | Server Component、Route Handler、SSR |
| UI | React 19、TypeScript 5 | 画面と型安全な実装 |
| CSS | Tailwind CSS 4 / PostCSS、カスタムCSS | スタイルのビルドと画面デザイン |
| データベース | Supabase PostgreSQL | 永続化、ビュー、制約、RPC、監査ログ |
| DBクライアント | `@supabase/supabase-js` | サーバーからのDBアクセス |
| パスワード | `@noble/hashes` | Argon2idによるハッシュ化・照合 |
| ホスティング | Vercel | Next.js本番実行、Preview環境 |
| Worker互換 | Vinext、Vite、Cloudflare Workers | 互換ビルドと自動テスト |
| 品質管理 | ESLint、Node.js Test Runner | 静的検査と自動テスト |

必要なNode.jsバージョンは `>=22.13.0` です。正確な依存バージョンは [`package.json`](./package.json) を参照してください。

## 実装済みのセキュリティ対策

### 認証とパスワード

- パスワードはユーザーごとのランダムソルトを用いた **Argon2id** でハッシュ化し、平文を保存しません。
- 初期パスワードは10文字以上かつ英字・数字を必須とし、初回ログイン後の変更を強制します。
- ID不存在、パスワード不一致、ロック、利用停止など、資格情報に関するログイン失敗は同じ `401` 応答に統一し、アカウント列挙を抑止します。
- 存在しないIDでもダミーハッシュを照合し、応答時間差を小さくしています。
- 5回連続失敗したアカウントは15分間ロックします。
- IP単位のログイン試行制限をSupabaseで共有し、複数インスタンス間でも原子的にカウントします。既定値は15分間に30回、超過後15分ブロックです。
- IPアドレスは生値で保存せず、`IP_HASH_SECRET`を使ったHMAC-SHA-256値のみを保存・監査します。

### セッション

- Web Crypto APIで32バイトのランダムトークンを生成し、DBにはSHA-256ハッシュだけを保存します。
- Cookieには `HttpOnly`、`Secure`、`SameSite=Lax` を設定し、有効期限を8時間に制限します。
- ログアウト時はCookie削除に加え、DB上のセッションも失効させます。
- `credential_version`をセッション発行時に保存し、パスワード変更・再設定、権限変更、利用停止・修了・退校時に既存セッションを一括失効させます。
- パスワード照合からセッション発行までの競合を防ぐため、DB関数がユーザー行を `FOR UPDATE` でロックし、資格情報世代を再検証してから発行します。

### 認可とデータ保護

- 受講生／管理者のRBACをServer ComponentとRoute Handlerの両方で検証します。
- 受講生IDや管理者IDはリクエスト本文を信用せず、検証済みセッションから決定します。
- 特権RPC内でも有効な管理者であることを再確認します。
- Supabaseの秘密鍵は `server-only` モジュールに隔離し、`NEXT_PUBLIC_` 環境変数を使用しません。
- 対象テーブルでRLSを有効化し、`anon` / `authenticated` ロールからの直接操作を剥奪しています。
- 特権RPCは `public` / `anon` / `authenticated` の実行権限を剥奪し、サーバーの `service_role` だけに限定しています。
- ユーザー状態変更では自分自身への危険な操作と、最後の有効な管理者の削除をDB側でも防止します。
- JSON APIレスポンスに `Cache-Control: no-store` を設定します。

### Web・リクエスト保護

- 状態変更APIは `Origin`、Fetch Metadata、`Referer`を使って同一オリジンを検証し、クロスサイト要求を拒否します。
- 本番レスポンスにCSP、HSTS、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、COOPを設定します。
- CSPで外部スクリプト、iframe、object埋め込みを拒否します。現状はReact/Vinextのブートストラップとの互換性のため、同一オリジンのインラインscript/styleを許可しています。
- Vercel環境ではプラットフォームが上書きする `x-vercel-forwarded-for` だけを信頼します。Vercel以外では明示的に信頼済みプロキシを設定しない限り転送ヘッダーを信用しません。
- 本番で `IP_HASH_SECRET` が未設定または32文字未満の場合は、IP生値の保存へフォールバックせずログイン処理を安全側に停止します。

### 整合性と監査

- 同一日・同一時限の重複、時限範囲、日付範囲、状態値などをアプリとDB制約の両方で検証します。
- 届出修正前後はリビジョンとして保存し、届出取消は物理削除ではなく状態変更で扱います。
- 複数テーブル更新はDBトランザクションで実行し、途中失敗時の部分更新を防ぎます。
- 管理操作、ログイン成功・失敗、レート制限、ログアウト、認可拒否、警告対応を監査ログへ記録します。
- パスワードやパスワードハッシュは監査メタデータへ保存しません。
- 警告対応履歴は更新・削除を許可しない追記型イベントとして保存します。

## セットアップ

### 1. 必要環境

- Node.js `>=22.13.0`
- npm
- Supabase PostgreSQLプロジェクト

### 2. 依存関係と環境変数

```bash
npm install
cp .env.example .env.local
```

`.env.local`を設定します。

| 変数 | 必須 | 説明 |
| --- | --- | --- |
| `SUPABASE_URL` | 必須 | SupabaseプロジェクトURL |
| `SUPABASE_SECRET_KEY` | 必須 | サーバー専用のSecret key |
| `IP_HASH_SECRET` | 本番必須 | IPをHMAC化する32文字以上のランダム値 |
| `TRUST_PROXY_IP_HEADERS` | 任意 | Vercel以外の信頼済みリバースプロキシ配下だけで `true` |
| `LOGIN_RATE_LIMIT_MAX_ATTEMPTS` | 任意 | 期間内の試行上限。既定30回 |
| `LOGIN_RATE_LIMIT_WINDOW_SECONDS` | 任意 | 集計期間。既定900秒 |
| `LOGIN_RATE_LIMIT_BLOCK_SECONDS` | 任意 | ブロック期間。既定900秒 |

レガシーなSupabaseプロジェクトでは `SUPABASE_SERVICE_ROLE_KEY` も利用できます。秘密値に `NEXT_PUBLIC_` を付けたり、Gitへコミットしたりしないでください。

### 3. データベース

[`supabase/migrations`](./supabase/migrations) のSQLをファイル名順に適用します。既存環境へ適用する場合は、先にバックアップを取得し、本番と分離した環境で検証してください。

このシステムのログインはSupabase Authではなく、`app_users`と`app_sessions`を使う独自認証です。

### 4. 開発サーバー

```bash
npm run dev
```

通常は [http://localhost:3000](http://localhost:3000) で起動します。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | Next.js開発サーバーを起動 |
| `npm run build` | Vercelと同じNext.js本番ビルド |
| `npm start` | Next.js本番サーバーを起動 |
| `npm test` | Worker互換ビルド後、全自動テストを実行 |
| `npm run lint` | ESLintを実行 |
| `npm run build:worker` | Vinext / Cloudflare Worker互換ビルド |

テストでは欠席計算の境界値、警告段階、匿名アクセス、ロール境界、所有者境界、クロスオリジン拒否、セッションCookie、セキュリティヘッダー、DB権限・RPC構成などを確認します。

## Vercelへのデプロイ

1. GitリポジトリをVercelへ接続し、Framework Presetを `Next.js` にします。
2. PreviewとProductionへ必要な環境変数を登録します。
3. Productionとは分離したSupabaseへマイグレーションを適用します。
4. Previewでログイン、初回パスワード変更、権限境界、届出、集計、管理操作を確認します。
5. 本番DBをバックアップしてから、マイグレーションをファイル名順に適用します。
6. 本番管理者を用意し、デモユーザーや固定パスワードを無効化してからProductionへ昇格します。

## 本番運用前の確認事項

実装済みの対策だけで本番安全性が自動的に保証されるわけではありません。少なくとも次を完了してください。

- マイグレーションに含まれるデモ用の固定管理者・固定パスワードを本番データから分離し、既存セッションも失効させる
- Preview / ProductionのSupabaseと環境変数を分離する
- `IP_HASH_SECRET`に十分長いランダム値を設定する
- 入力検証を共通スキーマへ統一する
- 認証・認可・所有者境界の結合テストと、管理者操作のE2Eテストを追加する
- CSPのインライン許可をnonce方式へ移行できるか検討する
- エラー監視、アラート、Supabaseバックアップ・復旧手順、監査ログの保管期間を決める

最新の実装状況と未完了項目は [`TASK.md`](./TASK.md) を参照してください。

## コントリビューション

IssueとPull Requestを歓迎します。

- バグ報告: [Bug report](https://github.com/kazu2377/attendance/issues/new?template=bug_report.yml)
- 機能提案: [Feature request](https://github.com/kazu2377/attendance/issues/new?template=feature_request.yml)
- 開発・提出手順: [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- 脆弱性の報告: [`SECURITY.md`](./SECURITY.md)

大きな変更は実装前にIssueで相談してください。脆弱性、認証情報、個人情報は公開Issueへ投稿せず、Security Policyに記載した非公開窓口を利用してください。

## ライセンス

[MIT License](./LICENSE)です。利用、複製、変更、結合、公開、配布、サブライセンス、販売が可能です。詳しい条件と免責事項はライセンス本文を確認してください。

## ディレクトリ構成

```text
app/                    Next.js画面、コンポーネント、Route Handler
lib/auth/               パスワード、セッション、認証・認可、監査
lib/attendance/         欠席表示と警告ロジック
lib/dashboard/          受講生・管理者向けのデータ取得
lib/supabase/           サーバー専用Supabaseクライアント
supabase/migrations/    PostgreSQLスキーマ、ビュー、RPC
tests/                  Node.js Test Runnerによる自動テスト
worker/                 Vinext / Cloudflare Worker互換エントリ
```

## 関連ドキュメント

- [`SPEC.md`](./SPEC.md): 業務要件、画面、データ設計、セキュリティ要件
- [`TASK.md`](./TASK.md): 実装状況、本番前チェック、更新履歴
- [`CONTRIBUTING.md`](./CONTRIBUTING.md): 開発参加とPull Requestの手順
- [`SECURITY.md`](./SECURITY.md): 脆弱性の非公開報告とセキュリティポリシー
- [`LICENSE`](./LICENSE): MIT License
- [`.env.example`](./.env.example): 環境変数のひな形
- [`supabase/migrations`](./supabase/migrations): データベース定義
