# Attend 欠席管理システム仕様書

## 1. 文書情報

- ステータス: 初回パスワード変更実装版（v0.7）
- 対象: 学校向け欠席管理
- 判定期間: ユーザーごとに設定する訓練期間
- タイムゾーン: Asia/Tokyo
- 技術構成: Next.js + Supabase PostgreSQL
- UI基準: 添付の Coinbase-design-analysis を業務システム向けに適用

## 2. 目的

生徒が欠席・遅刻・早退・公欠を届け出し、自分の欠席実績、判定用欠席日数、退校ラインまでの残り日数を確認できるようにする。管理者は届出とユーザーを管理し、必要な修正・取消・公欠確認を行えるようにする。

## 3. 権限

### 3.1 生徒

- ログイン
- 自分のダッシュボード閲覧
- 欠席届の新規提出
- 自分が提出した届出の閲覧
- ログアウト
- 提出後の変更・取消は不可
- 他人の情報は閲覧不可
- 管理画面は利用不可

### 3.2 管理者

- ログイン
- 全ユーザーの一覧・検索
- ユーザーの新規登録・利用停止
- 全届出の閲覧
- 届出の修正・取消
- 公欠の確認
- 欠席上限の個別設定
- コース名、訓練期間、開始日、終了日の個別設定
- 退校ライン到達者の確認
- 操作履歴の閲覧

## 4. 出席・欠席の計算

### 4.1 基本単位

- 通常の訓練日は1日6時限
- 同一日の欠席が1〜3時限なら0.5日として計算
- 同一日の欠席が4〜6時限なら1.0日として計算
- 遅刻または早退で欠けた時限も、その日の欠席時限へ合算する
- 公欠 = 0日
- 同じ時限に複数の区分を重複加算しない

### 4.2 実欠席日数

```text
1日の欠席換算 =
  0時限の場合 0日
  1〜3時限の場合 0.5日
  4〜6時限の場合 1.0日

実欠席日数 = 訓練期間内の「1日の欠席換算」の合計
```

表示および内部値は0.5日単位で保持する。

例:

- 1時限欠席 = 0.5日
- 2時限欠席 = 0.5日
- 3時限欠席 = 0.5日
- 4時限欠席 = 1.0日
- 5時限欠席 = 1.0日
- 6時限欠席 = 1.0日
- 同じ日に2時限欠席を2回届け出た場合は、合計4時限として1.0日

### 4.3 判定用欠席日数

```text
判定用欠席日数 = ceil(実欠席日数)
```

小数点以下はすべて切り上げる。

例:

- 実欠席 8.0日 → 判定用 8日
- 実欠席 8.5日 → 判定用 9日
- 実欠席 10.5日 → 判定用 11日

### 4.4 退校ライン

```text
退校ライン到達 = 判定用欠席日数 >= 欠席上限日数
```

- 欠席上限は管理者がユーザーの訓練条件ごとに設定する
- 例: Web制作実践コース、3か月、上限11日
- コースの標準上限を初期値として利用できるが、ユーザーごとの上書きを可能にする
- 実欠席10.5〜11.0日は判定用11日となり、退校ライン到達
- システムは「退校ライン到達」を自動判定する
- 法的・校務上の最終処分は自動確定せず、管理者が確認して別途決定する
- 残り日数は `訓練条件の上限日数 - 実欠席日数` として表示する
- 画面では実欠席・判定用欠席・残り時限を同時に表示し、誤解を防ぐ

## 5. 届出区分

| 区分 | 入力 | 欠席換算 | 管理者確認 |
| --- | --- | ---: | --- |
| 欠席 | 日付、対象時限、理由、備考 | 日ごとに1〜3時限=0.5日、4時限以上=1.0日 | 不要 |
| 遅刻 | 日付、影響した時限、理由、備考 | その日の欠席時限へ合算 | 不要 |
| 早退 | 日付、影響した時限、理由、備考 | その日の欠席時限へ合算 | 不要 |
| 公欠 | 日付、対象時限、理由、備考 | 0日 | 必要 |

公欠が管理者に却下された場合は、通常欠席へ変更できる。変更は管理者のみが行う。

## 6. 届出状態

- `submitted`: 提出済み
- `confirmed`: 管理者確認済み
- `adjusted`: 管理者修正済み
- `cancelled`: 管理者取消済み
- `public_pending`: 公欠確認待ち
- `public_confirmed`: 公欠確認済み
- `public_rejected`: 公欠却下

生徒が提出した時点で記録を確定し、生徒向け更新・削除機能は提供しない。

## 7. 画面

画面はNext.jsのServer Componentを基本とする。ルートごとにCookieのセッションを検証し、DB上の最新ロールを取得してからHTMLを生成する。生徒用ルートから管理者コンポーネントを参照せず、管理者用ルートから生徒本人向け画面を参照しない。

- `/`: セッションとロールに応じて適切な画面へ移動
- `/login`: 未ログインユーザー専用
- `/password/change`: 初期パスワード変更が必要なログインユーザー専用
- `/dashboard`: 生徒専用
- `/reports/new`: 生徒専用
- `/history`: 生徒専用
- `/admin`: 管理者専用

フォームの時限選択、確認ダイアログ、履歴検索など、ブラウザ操作が必要な小さな部分だけClient Componentとする。認証、認可、データ取得、欠席換算の確定はクライアントへ委ねない。

### 7.1 ログイン

- 学籍番号
- パスワード
- パスワード表示切替
- エラーは「IDまたはパスワードが正しくありません」に統一
- アカウントの存在有無を推測できる表示はしない

### 7.2 生徒ダッシュボード

- 実欠席日数
- 判定用欠席日数
- 上限日数
- コース名
- 訓練期間
- 残り日数・残り時限
- 退校ラインの状態
- 最近の届出
- 欠席届への導線
- 計算ルールの注記

### 7.3 欠席届

- 対象日
- 区分
- 対象時限（1〜6、複数選択可）
- 理由
- 備考
- 提出後に変更・取消できないことへの同意
- 最終確認ダイアログ
- 保存成功時は確認ダイアログを閉じ、提出完了を表示して履歴画面へ移動する

制約:

- 対象時限を1つ以上必須とする
- 同一日・同一時限の重複届出を拒否する
- 過去90日より前の届出は拒否する
- 未来30日より先の届出は拒否する
- 公欠は確認が完了するまで仮状態で表示する

### 7.4 履歴

- 自分の届出だけを表示
- 日付、区分、対象時限、理由、換算、状態
- キーワード検索
- 区分フィルター
- 編集・削除ボタンは表示しない

### 7.5 管理ダッシュボード

- 未確認届出数
- 残り2日以下の要注意者数
- 退校ライン到達者数
- 届出一覧
- 生徒検索
- 届出修正
- 届出取消
- 公欠確認
- ユーザー登録・利用停止
- コース名、訓練期間、開始日、終了日の設定
- ユーザーごとの欠席上限設定

現在は届出一覧、検索、区分・状態絞り込み、ページング、通常届出の確認、公欠の承認・却下、届出修正、取消、最近の監査履歴に加え、生徒登録と登録時の訓練条件設定まで実装済み。登録済みユーザーの訓練条件変更、利用状態変更、コース管理は次段階とする。

### 7.6 生徒登録

- 管理者だけが実行できる
- 受講生ID、氏名、初期パスワードを入力する
- 利用中のコースを選択する
- 訓練月数、開始日、終了日、欠席上限を設定する
- 欠席上限は0.5日単位、0.5〜366日の範囲とする
- 初期パスワードは10文字以上で英字と数字を含める
- 初期パスワードはサーバーでArgon2idハッシュへ変換し、平文を保存しない
- 生徒と訓練条件は同一DBトランザクションで登録する
- 登録失敗時は生徒・訓練条件のどちらも保存しない
- 実行管理者、対象生徒、コース、期間、上限を監査ログへ保存する
- 監査ログに初期パスワードやパスワードハッシュを保存しない

### 7.7 初回パスワード変更

- 管理者が新規登録した生徒は`password_change_required = true`とする
- 機能導入時点でパスワード変更履歴のない既存生徒にも一度だけ変更を求める
- 初期パスワードでログイン後は`/password/change`へ強制的に移動する
- 変更が完了するまでダッシュボード、届出、履歴、管理画面を表示しない
- 変更が完了するまでパスワード変更とログアウト以外の業務APIを拒否する
- 現在の初期パスワードをサーバーで再照合する
- 新しいパスワードは10文字以上で英字と数字を含める
- 現在と同じパスワードへの変更を拒否する
- 新しいパスワードはサーバーでArgon2idハッシュへ変換する
- パスワード更新、変更必須フラグ解除、全セッション失効、監査ログ記録を同一DBトランザクションで行う
- 変更完了後はCookieを削除し、新しいパスワードでの再ログインを求める
- パスワードおよびパスワードハッシュを監査ログへ保存しない

## 8. 認証

Supabase Authは使わず、独自の通常テーブルを使用する。ただしパスワードとセッションは次の安全要件を必須とする。

### 8.1 ユーザーテーブル

- パスワードは平文保存禁止
- Argon2idでハッシュ化
- ユーザーごとにソルトを使用
- ログインIDは学籍番号
- ログイン失敗回数とロック期限を保持
- 管理者だけがユーザー登録可能
- 初期パスワード変更の要否と変更日時を保持

### 8.2 セッション

- ログイン成功時に暗号学的に安全なランダムトークンを生成
- DBにはトークンそのものではなくSHA-256ハッシュを保存
- ブラウザには `HttpOnly`, `Secure`, `SameSite=Lax` Cookieを保存
- セッション有効期限は8時間
- 操作時に有効期限を延長できる最大期限は24時間
- ログアウト時はサーバー側セッションを失効
- 権限変更・利用停止時は既存セッションをすべて失効

## 9. サーバーサイド接続

- Supabaseへの接続はサーバーのみ
- ブラウザへSupabase URL、anon key、service role keyを公開しない
- DB読み書きはServer ActionsまたはRoute Handlersを経由
- `SUPABASE_SECRET_KEY`はサーバー環境変数のみ（旧プロジェクトは`SUPABASE_SERVICE_ROLE_KEY`も利用可）
- Client ComponentからSupabase SDKを呼ばない
- ブラウザから送られたuserId、role、換算値を信用しない
- 認証ユーザーID、権限、換算値はサーバー側で再計算する

## 10. 認可

すべてのServer ActionとRoute Handlerで次を行う。

1. Cookieからセッショントークンを取得
2. トークンをハッシュ化し、セッションテーブルを検索
3. 失効・有効期限・ユーザー利用状態を確認
4. DB上のユーザー権限を取得
5. 対象リソースの所有者または管理者であることを確認
6. 入力をスキーマ検証
7. 操作を実行
8. 管理操作は監査ログへ記録

生徒用の更新・削除エンドポイントは作成しない。UIでボタンを隠すだけでは認可としない。

## 11. 推奨API・Server Actions

### 生徒

- `loginAction(loginId, password)`
- `logoutAction()`
- `getDashboardAction()`
- `createAttendanceReportAction(input)`
- `getMyReportsAction(filter)`

### 管理者

- `getAdminSummaryAction()`
- `getReportsAction(filter)`
- `adjustReportAction(reportId, input, reason)`
- `cancelReportAction(reportId, reason)`
- `confirmPublicAbsenceAction(reportId)`
- `createUserAction(input)`
- `suspendUserAction(userId, reason)`
- `createCourseAction(input)`
- `setTrainingEnrollmentAction(userId, input)`

### 11.1 現在実装済みのRoute Handlers

- `POST /api/auth/login`: 独自ユーザーテーブルでログイン
- `POST /api/auth/logout`: サーバー側セッションを失効
- `POST /api/auth/password`: 本人の初期パスワードを変更し、全セッションを失効
- `GET /api/dashboard`: ログインユーザー自身の訓練条件、集計、届出履歴を取得
- `POST /api/reports`: 生徒本人の欠席届をトランザクションで保存
- `POST /api/admin/reports/actions`: 管理者による確認、公欠承認・却下、修正、取消
- `POST /api/admin/students`: 管理者による生徒と訓練条件の同時登録
- 生徒向けの更新・削除エンドポイントは提供しない

`POST /api/admin/reports/actions`はCookieのセッション、DB上の最新ロール、利用状態、同一オリジン、入力値をサーバーで検証する。クライアントから実行者IDを受け取らない。

`POST /api/admin/students`も同じ認証・認可・同一オリジン検証を行う。パスワードはRoute Handler内でArgon2idハッシュ化し、DB関数`create_student_with_enrollment`が管理者権限を再確認してから`app_users`、`training_enrollments`、`audit_logs`を1トランザクションで更新する。

`POST /api/auth/password`はCookieの本人セッション、初期パスワード変更必須状態、現在のパスワード、入力条件、同一オリジンをサーバーで確認する。DB関数`change_initial_password`がユーザー行をロックし、パスワード更新、変更必須フラグ解除、全セッション失効、監査ログ記録を1トランザクションで実行する。

### 11.2 現在実装済みの画面ルート

- `GET /`: ロール別の入口
- `GET /login`: 独自認証のログイン画面
- `GET /password/change`: 初回ログイン時のパスワード強制変更画面
- `GET /dashboard`: 生徒専用のサーバーレンダリング画面
- `GET /reports/new`: 生徒専用の欠席届画面
- `GET /history`: 生徒専用の履歴画面
- `GET /admin`: 管理者専用の閲覧画面

各保護画面は`requireStudent()`または`requireAdmin()`をサーバーで実行する。静的HTMLの表示切替によるロール制御は使用しない。

## 12. データモデル

### `app_users`

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| login_id | text unique | 学籍番号または管理者ID |
| password_hash | text | Argon2idハッシュ |
| password_change_required | boolean | 初期パスワード変更が必要か |
| password_changed_at | timestamptz nullable | パスワード変更日時 |
| display_name | text | 氏名 |
| role | text | student / admin |
| status | text | active / suspended / graduated / withdrawn |
| failed_login_count | integer | 連続失敗回数 |
| locked_until | timestamptz nullable | ロック期限 |
| created_at | timestamptz | 作成日時 |
| updated_at | timestamptz | 更新日時 |

### `training_courses`

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| name | text | コース名 |
| default_duration_months | integer | 標準訓練月数 |
| default_absence_limit_days | numeric | 標準欠席上限 |
| active | boolean | 利用可否 |
| created_at | timestamptz | 作成日時 |
| updated_at | timestamptz | 更新日時 |

### `training_enrollments`

ユーザーの欠席集計と判定は、年度ではなくこの訓練登録単位で行う。

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| user_id | uuid | app_users.id |
| course_id | uuid | training_courses.id |
| course_name_snapshot | text | 登録時のコース名 |
| duration_months | integer | 訓練期間の月数 |
| start_date | date | 訓練開始日 |
| end_date | date | 訓練終了日 |
| absence_limit_days | numeric | このユーザーの上限日数 |
| status | text | scheduled / active / completed / cancelled |
| created_at | timestamptz | 作成日時 |
| updated_at | timestamptz | 更新日時 |

### `app_sessions`

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| user_id | uuid | app_users.id |
| token_hash | text unique | セッショントークンのハッシュ |
| expires_at | timestamptz | 有効期限 |
| last_seen_at | timestamptz | 最終利用日時 |
| revoked_at | timestamptz nullable | 失効日時 |
| ip_hash | text nullable | 監査用IPハッシュ |
| user_agent | text nullable | ブラウザ情報 |
| created_at | timestamptz | 作成日時 |

### `attendance_reports`

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| user_id | uuid | 届出者 |
| training_enrollment_id | uuid | 対象の訓練登録 |
| attendance_date | date | 対象日 |
| report_type | text | absent / late / early_leave / public_absence |
| reason | text | 理由 |
| note | text nullable | 備考 |
| status | text | 届出状態 |
| submitted_at | timestamptz | 提出日時 |
| created_at | timestamptz | 作成日時 |
| updated_at | timestamptz | 更新日時 |

### `attendance_report_periods`

| 列 | 型 | 説明 |
| --- | --- | --- |
| id | uuid | 主キー |
| report_id | uuid | attendance_reports.id |
| period_number | smallint | 1〜6 |

`report_id + period_number`に一意制約を設定する。同一ユーザー・対象日・時限の重複はトランザクション内で検査する。

### `attendance_report_revisions`

管理者による修正前後の値、理由、実行者、実行日時を保存する。元の提出内容を上書きして消失させない。

### `audit_logs`

管理者操作、ログイン、ログアウト、失敗した認可を記録する。機密情報、パスワード、セッショントークンは記録しない。

### 集計ビュー

- `attendance_daily_totals`: 同一ユーザー・訓練登録・対象日の重複しない時限を集約し、1〜3時限を0.5日、4〜6時限を1.0日へ換算する
- `training_absence_summary`: 訓練登録単位の実欠席、切り上げ後の判定用欠席、残り日数、退校ライン到達状態を返す

### Supabase実装状況

- プロジェクト: `attendance-management`
- プロジェクト参照ID: `kdczgdvifdrjgnswykhy`
- テーブル: 8件
- 集計ビュー: 2件
- 8テーブルすべてでRow Level Securityを有効化
- `anon` / `authenticated`には直接権限を付与しない
- `sb_secret_`形式の秘密鍵はサーバー環境変数だけで使用する
- 初期コースとして「Web制作実践コース / 3か月 / 上限11日」を登録

## 13. セキュリティ

- Server ActionsでもCSRF対策としてOrigin確認
- 全入力をZod等で検証
- SQLはSupabase SDKまたはパラメータ化クエリのみ
- ログインはID・IP単位でレート制限
- 5回連続失敗で15分ロック
- エラーレスポンスに内部情報を含めない
- 管理者操作は再認可し監査ログを残す
- service role keyをログへ出さない
- 個人情報を含むレスポンスに `Cache-Control: no-store`
- セキュリティヘッダーを設定

## 14. UIデザイン仕様

- 基本背景: `#ffffff`
- 主要アクション: `#0052ff`
- 主要文字: `#0a0b0d`
- 補助文字: `#5b616e`
- ソフト背景: `#f7f7f7`
- ダークヒーロー: `#0a0b0d`
- ボタン: 高さ44px以上、ピル型
- フォーム: 高さ48px、角丸12px
- カード: 角丸24px
- 主要見出し: weight 400
- 数値: 等幅フォント
- 赤・緑は状態表示の文字色だけに使用
- デスクトップ最大幅: 1200px
- モバイル: 640px未満で1カラム
- タブレット: 820px未満で下部ナビへ切替

## 15. アクセシビリティ

- キーボード操作対応
- フォーカスリングを明示
- 入力には視覚的なラベルを付与
- 色だけで状態を伝えない
- 44px以上の操作領域
- テーブルは横スクロール可能
- `prefers-reduced-motion`に対応
- ダイアログはEscapeで閉じられる
- 進捗にはARIA値を付与

## 16. 監査・変更不可の実現

- 生徒用APIには更新・削除処理を実装しない
- 届出作成後の原本を保持する
- 管理者修正はrevisionとして履歴化
- 管理者取消は物理削除せずstatusを変更
- 監査ログは通常管理画面から編集不可

## 17. 現在の実装範囲

HTML/CSS/JavaScriptの静的iframeモックは廃止し、Next.jsへ移植済み。

- ログイン、生徒ダッシュボード、欠席届、履歴、管理画面を別ルート化
- セッションとロールに応じてサーバーで画面を選択
- 生徒画面は実データへ接続
- 管理画面は実データの閲覧と届出管理へ接続
- 管理者による確認・修正・取消・公欠承認・却下は実データへ接続
- 管理操作は変更前後と理由をrevisionへ保存し、監査ログも記録
- 管理者による生徒登録と訓練条件の初期設定は実データへ接続
- 新規生徒の初回パスワード強制変更と全セッション失効を実装
- 登録済みユーザーの訓練条件変更は次段階
- 旧静的HTMLとJavaScriptは公開対象から削除

### 17.1 動作確認用アカウント

- 生徒: `ST-2026-0142`
- 管理者: `ADMIN-001`
- パスワードはデモ環境用。DBにはArgon2idハッシュだけを保存する

## 18. 次の実装段階

進捗の詳細と完了条件は`TASK.md`で管理する。

1. 管理者によるパスワード再設定
2. ユーザー利用停止・修了・退校
3. コースと登録済み訓練条件の変更
4. 権限・利用状態変更時のセッション一括失効
5. 監査履歴の詳細検索・出力
6. E2Eテストの拡充
7. レート制限、セキュリティヘッダー、監視設定
