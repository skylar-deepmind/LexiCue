<p align="center"><img src="sites/public/lexicue-icon.png" width="88" alt="LexiCue"></p>
<h1 align="center">LexiCue</h1>
<p align="center"><strong>好きなものを読んで、使える言葉を覚える。</strong></p>
<p align="center"><a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.de.md">Deutsch</a></p>

<p align="center">
  <a href="https://github.com/skylar-deepmind/LexiCue/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/skylar-deepmind/LexiCue?style=flat-square&color=2563eb"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-2563eb?style=flat-square"></a>
  <a href="https://github.com/skylar-deepmind/LexiCue/actions/workflows/ci.yml"><img alt="CI status" src="https://github.com/skylar-deepmind/LexiCue/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/skylar-deepmind/LexiCue/releases"><img alt="macOS, Windows, Android" src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Android-526177?style=flat-square"></a>
  <a href="https://skylar-deepmind.github.io/LexiCue/ja/#feature-languages"><img alt="Interface: English, Japanese, German, Chinese" src="https://img.shields.io/badge/interface-EN%20%7C%20JA%20%7C%20DE%20%7C%20ZH-526177?style=flat-square"></a>
</p>

<p align="center"><a href="https://skylar-deepmind.github.io/LexiCue/ja/download/"><strong>無料でダウンロード</strong></a> · <a href="https://skylar-deepmind.github.io/LexiCue/ja/experience/">ブラウザで試す</a> · <a href="DISTRIBUTION.md">インストールガイド</a></p>

[![自分の英語素材を取り込む](sites/public/media/readme/ja/materials-desktop.webp)](https://skylar-deepmind.github.io/LexiCue/ja/)

## 自分の素材で英語を読む

読みたい英語の記事、本、字幕を取り込みます。分からない語句だけを調べ、元の文と一緒に保存。次に出会ったときに、前の文脈を思い出せます。

> macOS v0.4.7 には新しい読書ワークスペースが含まれます。iOS ベータ版は TestFlight で配布しています。

## 学習の流れを見る

スクリーンショットは現在の開発版を、サンプル素材とデスクトップ・スマートフォンのブラウザ表示で撮影したものです。 [7a0fdc79](https://github.com/skylar-deepmind/LexiCue/commit/7a0fdc79658537c978a0c5510e56b5f04c20e96b)

### 素材の取り込みとプレビュー

[![素材の取り込みとプレビュー](sites/public/media/readme/ja/import-desktop.webp)](https://skylar-deepmind.github.io/LexiCue/ja/guide/files/)

PDF、DOCX、EPUB、Markdown、TXT、SRT、VTT に対応し、ZIP から複数の素材をまとめて取り込めます。英語の本文を貼り付けたり、Webページや YouTube のリンクから取得したりして、内容をプレビューしてから保存できます。

### 原文のそばで辞書を引く

[![原文のそばで辞書を引く](sites/public/media/readme/ja/lookup-desktop.webp)](https://skylar-deepmind.github.io/LexiCue/ja/guide/reading/)

単語をタップすると原文のそばに辞書カードが開きます。発音ボタンは見出し語の隣にあり、語義は品詞別、関連する表現は該当する語義の下に並びます。スマートフォンでも選んだ単語がカードの上に見えます。Wiktionary のオフライン辞書を内蔵し、設定から追加パックも管理できます。

[スマートフォンの辞書カードを見る](sites/public/media/readme/ja/lookup-mobile.webp)

### 保存した例文と出典を開く

[![保存した例文と出典を開く](sites/public/media/readme/ja/saved-desktop.webp)](https://skylar-deepmind.github.io/LexiCue/ja/guide/vocabulary/)

2列の保存一覧で表現を選ぶと、元の文、利用できる訳文と出典を確認できます。自分の説明やメモを添え、出典から元の記事に戻れます。

### 別の記事で同じ単語に出会う

[![別の記事で同じ単語に出会う](sites/public/media/readme/ja/recall-desktop.webp)](https://skylar-deepmind.github.io/LexiCue/ja/guide/review/)

『A Call Before Dinner』の “She made time to call her sister” で time をタップし、保存した例文を開きます。前に『A Walk by the Sea』で保存した “I finally made time for a walk by the sea” が出典とともに表示されます。

> ブラウザ体験ではサンプルを使った読書、辞書検索、保存ができます。端末のペアリングと新規翻訳の生成はインストール版で利用できます。

## 主な機能

- **[必要なときに翻訳・聴読する](https://skylar-deepmind.github.io/LexiCue/ja/guide/reading/)** — 必要に応じて中国語訳を表示できます。読み上げ中の文は強調表示され、一時停止、再開、速度変更が可能です。素材に元の音声があれば、その音声を再生できます。
- **[前回の位置から読み続ける](https://skylar-deepmind.github.io/LexiCue/ja/guide/insights/)** — 素材を開き直すと、前回の読書位置に戻ります。設定や保存した出典から戻ると、検索、ページ、スクロール位置、展開した例文と辞書の状態も復元します。
- **[読む素材を整理する](https://skylar-deepmind.github.io/LexiCue/ja/guide/files/)** — 読んでいる素材だけをデスクに置き、ライブラリ全体は検索、タグ、並べ替え、ページで探せます。保存した表現と例文は別々にページ分け。素材を削除しても、保存した原文、意味、メモは残ります。
- **[4つの表示言語と5つのテーマ](https://skylar-deepmind.github.io/LexiCue/ja/guide/settings/)** — 学習対象は英語です。表示言語は英語・中国語・日本語・ドイツ語。5つのテーマと読書画面の文字サイズを選べます。
- **[データを自分の手元に](https://skylar-deepmind.github.io/LexiCue/ja/guide/faq/)** — 設定からローカルバックアップをエクスポート、復元できます。現在の開発版では完全バックアップに保存済みの添付ファイルも含められます。過去の学習記録は履歴で確認できます。
- **[Mac と iPhone で続きを](https://skylar-deepmind.github.io/LexiCue/ja/guide/settings/)** — 設定の「デバイス同期」で QR コードを読み取り、両端末で確認コードを照合します。ペアリング済みの Mac と iPhone は、同じローカルネットワークで素材、保存した文脈、メモ、タグ、読書位置を交換します。現在の開発版では表紙、保持した元ファイル、元の音声も転送できます。

## ダウンロードとインストール

macOS v0.4.7 では、Apple Silicon と Intel 向けの公証済み DMG をダウンロードできます。Windows x64 と Android arm64 向けに v0.4.7 のベータ版を用意しています。

[**macOS v0.4.7**](https://github.com/skylar-deepmind/LexiCue/releases/tag/v0.4.7-macos) · [**Windows / Android v0.4.7**](https://github.com/skylar-deepmind/LexiCue/releases/tag/v0.4.7)

導入前にリリースノートと環境別のインストール案内を確認してください。公開 iPhone パッケージはありません。 [インストールガイド](DISTRIBUTION.md).


## プライバシーと任意の接続

読書素材、保存した文脈、ローカル辞書は端末に保存します。Webページや YouTube の取り込み、オンライン辞書、翻訳、読み上げを利用する際には通信が発生することがあります。ペアリングした Apple 端末はローカルネットワーク内で直接データを交換します。端末の設定、モデル、認証情報は各端末に保存します。

## プロジェクトを支援

[作者を支援 — Patreon](https://www.patreon.com/16942122/join) · [爱发电 / Aifadian](https://www.ifdian.net/a/skylar-lexicue) · [GitHub Star](https://github.com/skylar-deepmind/LexiCue)

## 開発

Node.js 22.12+ · Rust · CMake 3.22+ · C++17.

```sh
npm ci
npm run tauri dev
npm run build
npm test
cd src-tauri && cargo test
```

[Marketing / README / Website / Video](sites/README.md)

## ライセンス

[MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [Dictionary packs](DICTIONARY_PACK.md)
