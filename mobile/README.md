# Attend Mobile

Attendの受講生向けReact Nativeアプリです。Playストア版Expo Goと互換性のあるExpo SDK 54とExpo Routerで構成しています。

## 実装済み

- ホーム：欠席状況と退校ラインまでの残り日数
- 届出：区分、日付、時限、理由、備考をNext.js APIへ送信
- 履歴：提出済み届出と区分フィルター
- マイページ：受講生、コース、訓練期間、ログアウト
- ログイン：モバイル専用Bearerセッションを端末のSecureStoreへ保存
- 初期パスワード変更：変更完了後に新しいパスワードで再ログイン

## 起動

実機とMacを同じWi-Fiへ接続し、2つのターミナルで起動します。

```bash
# ターミナル1: Next.js API
npm run dev:mobile-api

# ターミナル2: Expo Go
npm run mobile
```

`mobile/.env.local`の`EXPO_PUBLIC_API_URL`には、スマートフォンから到達できる
MacのLANアドレスを設定します。`localhost`はスマートフォン自身を指すため使用できません。
Wi-FiやIPアドレスが変わった場合は、この値も更新してExpoを再起動してください。

`npm run mobile`は実機確認用にTunnel接続とExpo Goを明示して起動します。
表示されたQRコードをExpo Goアプリから読み取ってください。モバイルAPIのログイン試行制限、
セッション失効、権限判定、届出検証は既存Web版と同じSupabaseデータを使用します。
