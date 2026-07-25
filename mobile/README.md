# Attend Mobile

Attendの受講生向けReact Nativeアプリです。Expo SDK 57とExpo Routerで構成しています。

## 現在の範囲

- ホーム：欠席状況と退校ラインまでの残り日数
- 届出：区分、時限、理由、備考の入力と送信完了表示
- 履歴：提出済み届出と区分フィルター
- マイページ：受講生、コース、訓練期間、設定

現在は画面と操作を確認するためのモックデータ版です。次段階で既存Next.js APIへ接続します。

## 起動

リポジトリ直下から実行できます。

```bash
npm run mobile
```

または`mobile`ディレクトリで実行します。

```bash
npm start
npm run ios
npm run android
npm run web
```

Expo SDK 57はNode.js 22.13以降が必要です。
