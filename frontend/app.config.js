/**
 * app.json の設定に、環境変数から読む値を足す。
 * （app.json は環境変数を読めないので、ここで足している）
 *
 * GOOGLE_MAPS_API_KEY: Android の地図（Google マップ）に必要な API キー。
 *   iOS は Apple マップなので不要。Expo Go で動かすときも不要。
 *   開発ビルドを作るときに .env か Expo Build の環境変数に入れておく。
 */
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      "react-native-maps",
      { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY },
    ],
  ],
});
