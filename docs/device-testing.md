# Atlas を実機（スマホ）で試す

## まず知っておくこと

- ストアにある **Expo Go は最新の SDK 58 専用**です。Atlas は SDK 57 なので、ストア版の Expo Go では開けません。
- そこで、Atlas 専用の「開発ビルド」（中身は Expo Go と同じように PC からコードを読み込むアプリ）をスマホに入れて動かします。
- 開発ビルドは一度入れれば、画面やロジックの変更は PC で保存するだけでスマホに反映されます。作り直しが要るのは、ネイティブのライブラリや `app.json` を変えたときだけです。
- 画面ロック中の移動記録（バックグラウンド記録）も、開発ビルドなら試せます。

全体の流れ:

1. PC でバックエンドを起動する
2. スマホから PC のバックエンドに繋がるように設定する
3. 開発ビルドを作ってスマホに入れる（最初の 1 回だけ）
4. PC で `npx expo start` してスマホのアプリから繋ぐ

PC とスマホは **同じ Wi-Fi** に繋いでおいてください。

---

## 1. バックエンドを起動する

```bash
cd backend
cp .env.example .env   # 初回だけ。DATABASE_URL と JWT_SECRET を入れる
npm install
npm run start:dev
```

`http://localhost:3000` で動きます。バックエンドは `0.0.0.0` で待ち受けるので、同じ Wi-Fi のスマホからも届きます。

## 2. スマホから PC に繋がるようにする

PC の IP アドレスを調べます。

- Mac: `ipconfig getifaddr en0`
- Windows: `ipconfig` の「IPv4 アドレス」

`frontend/.env` を作り、その IP を書きます（`localhost` のままだとスマホ自身を指してしまい繋がりません）。

```bash
cd frontend
cp .env.example .env
```

```
EXPO_PUBLIC_API_URL=http://192.168.1.23:3000
```

PC のファイアウォールで、ポート **3000**（バックエンド）と **8081**（Metro）への接続を許可してください。
繋がるかは、スマホのブラウザで `http://<PCのIP>:3000/` を開いて確かめられます（「Hello World!」と出れば到達できています）。

## 3. 開発ビルドを作ってスマホに入れる（最初の 1 回）

Expo のクラウドでビルドする場合（Android と、Mac がない iPhone）の準備:

```bash
npm install -g eas-cli
eas login          # Expo アカウント（無料）でログイン
cd frontend
eas init           # Expo 側にプロジェクトを作る（初回だけ）
```

`eas init` が `app.json` に `extra.eas.projectId` を書き込みます。書き込めないと言われたら、表示された内容を `app.json` の `expo.extra.eas.projectId` に貼ってください。

### Android の場合（無料）

1. **Google マップの API キーを作る**（Android の地図表示に必要）
   - [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作り、「Maps SDK for Android」を有効にする
   - 「認証情報」→「API キーを作成」
2. **キーを Expo に登録する**（`.env` はクラウドビルドに送られないため）

   ```bash
   eas env:create --name GOOGLE_MAPS_API_KEY --value <APIキー> --environment development --visibility sensitive
   ```

3. **ビルドする**

   ```bash
   eas build --platform android --profile development
   ```

   10〜20 分ほどで終わり、インストール用の QR コードと URL が出ます。スマホで開いて APK を入れてください（「提供元不明のアプリ」の許可を求められたら許可）。

### iPhone の場合（Mac がある）

Xcode と無料の Apple ID で直接入れられます（7 日ごとに入れ直しが必要）。

0. Mac に Xcode（App Store から）と CocoaPods（`brew install cocoapods`）を入れておく。`npm install` も `frontend` で済ませておく
1. iPhone を USB で Mac に繋ぎ、iPhone の「設定 → プライバシーとセキュリティ → デベロッパモード」をオンにする
2. Xcode → Settings → Accounts で Apple ID を追加する
3. 実行する

   ```bash
   cd frontend
   npx expo run:ios --device
   ```

   署名チームを聞かれたら自分の Apple ID（Personal Team）を選びます。
   初回起動時に「信頼されていないデベロッパ」と出たら、iPhone の「設定 → 一般 → VPN とデバイス管理」で信頼してください。
   起動時に「ローカルネットワーク上のデバイスの検出と接続」の許可を聞かれたら「許可」してください（PC に繋ぐのに必要です）。

   この方法だと `eas init` や Expo のクラウドビルドは要りません。一度入れたあとは、Mac で `npx expo start` するだけで使えます（7 日経って起動できなくなったら `npx expo run:ios --device` をもう一度）。

### iPhone の場合（Mac がない）

有料の Apple Developer Program（年 99 ドル）が必要です。

```bash
eas device:create   # 出てきた QR を iPhone で開き、端末を登録する
eas build --platform ios --profile development
```

できあがった QR / URL から iPhone にインストールします。iPhone 側で「デベロッパモード」をオンにする必要があります。

## 4. 起動してスマホから繋ぐ

```bash
cd frontend
npx expo start
```

スマホに入れた Atlas（開発ビルド）を開くと、同じ Wi-Fi 上の PC が一覧に出るので選びます。出ないときはターミナルの QR コードを読み取ってください（iPhone はカメラ、Android はアプリ内の「Scan QR code」）。

---

## 試してほしいこと

- 新規登録 / ログイン
- 投稿一覧・検索・お気に入り
- 移動記録
  - 位置情報の許可で「常に許可」を選ぶと、画面ロック中も記録が続きます
  - Wi-Fi の外に出ると PC のバックエンドには届きませんが、記録は端末に保存され、Wi-Fi に戻ったときに自動で送られます
  - 記録開始時に周辺の地図を保存するので、電波がない場所でも地図が出ます

## うまくいかないとき

| 症状 | 確かめること |
| --- | --- |
| 「ネットワークエラー」になる | `EXPO_PUBLIC_API_URL` の IP、同じ Wi-Fi か、ファイアウォール（3000 番）。`.env` を変えたら `npx expo start --clear` で再起動 |
| アプリが PC を見つけられない | 同じ Wi-Fi か、ファイアウォール（8081 番）。だめなら `npx expo start --tunnel` |
| Android で地図が真っ白 | `GOOGLE_MAPS_API_KEY` を登録してからビルドしたか。キーを登録し直したらビルドし直す |
| 画面ロック中に記録が止まる | 位置情報が「常に許可」になっているか。Android は省電力設定で Atlas を制限しないようにする |
