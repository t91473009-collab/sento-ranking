# スーパー銭湯ランキング

スーパー銭湯を10項目（アクセス・タオル・きれいさ・サウナ・温泉・価格・食事・作業・岩盤浴・本）で採点し、S〜Dのランクで地図に並べる静的サイト。

- `index.html` / `style.css` / `app.js` … サイト本体（ビルド不要）
- `data/raw.json` … 調べた事実（料金・温度・設備・出典URL）。分からない項目は書かない
- `data/sentos.json` … サイトが読むデータ。`node tools/build-data.js` で raw.json から作る（位置は OpenStreetMap Nominatim）
- 採点は公開情報からの推定。未調査の項目は計算から外す

地図データ © OpenStreetMap contributors
