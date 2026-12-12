# GitHubの更新手順

1. 公開用ソースZIPだけを展開し、既存の shotlab-free-throw のルートに中身をコピーします。package.json、src、public、analysis などが既存と同じ階層にあることを確認します。ローカルで作業中の差分があれば先に退避してください。
2. ワークフローは .github/workflows/pages.yml にあります。ブラウザでアップロードする場合、隠しフォルダが転送されなくても既存の同名ワークフローがあれば使えます。旧版の src/App.tsx、src/BallTrajectory.tsx、src/Research.jsx、src/research.css、analysis/form_pca.R はこの版では使わないため、残っている場合は整理できます。
3. 変更したファイルの一覧を確認し、ソースだけをコミットします。Settings → Pages の Source は GitHub Actions を選びます。
4. Actions → Publish GitHub Pages → Run workflow で対象ブランチを選びます。テストとビルドを通過すると dist の内容だけが公開されます。モデルはビルド時に取得し、ハッシュを照合します。
5. 公開画面のフッターが 0.6.0 であることを確認します。以前の画面が出た場合はページを再読み込みします。「CSV・説明書」を押し、PDFと列一覧をダウンロードできることも確認します。

GitHubに置くのはアプリのソースだけです。確認用のHTML、画面画像、動画、研究データ一式は公開用ZIPに入れていません。
