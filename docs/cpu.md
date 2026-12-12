# 任意：ローカルCPU版

ブラウザでWebGLが利用できない場合、同じPCのPythonで推論できます。GitHub Pages / Static SpaceではこのCPUサーバーは動きません。

先にREADMEのセットアップを済ませ、`npm run build` で画面を作成してください。

Windows / PowerShell（Python 3.12）：

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r analysis\requirements.txt
.\.venv\Scripts\python.exe analysis\local_server.py
```

macOS / Linux：

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r analysis/requirements.txt
.venv/bin/python analysis/local_server.py
```

`http://127.0.0.1:8765` を開きます。CPU版は元動画の全フレームを処理します。ブラウザ版の標本化は30 Hzです。アップロード先は同じPCのループバックアドレスで、外部推論サービスには送りません。待受は127.0.0.1限定です。

ffprobeがあると元動画の提示時刻を利用します。ない場合はOpenCVの時刻、必要に応じて公称fpsへフォールバックします。Linuxで `libGLESv2.so.2` が不足する場合はOSのlibgles2が必要です。

セッションからCSVを再生成：

```sh
node analysis/export.mjs path/to/session.json results
```

公開用ソースに個人動画やサンプル解析JSONは含みません。モデルは `npm run setup:assets` で取得します。停止はターミナルでCtrl+C。一時ファイルはサーバー終了時に削除します。

## ボールと手元

姿勢の取得後、ボール検出と手元の追加処理はブラウザで行います。extract.py 単体の処理には含まれません。
