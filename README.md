# Babel-Unicode 3D
npm install / npm run dev（開発） / npm run build（dist/index.html 1枚に出力） / npm test（往復テスト）

- 文字表: Unicode 17.0、159,728字（`npm run gen`。変えると全住所がずれる）
- 1ページ1,000字。Feistel 6段の全単射（暗号用途ではない）
- `engine.ts` のラウンド関数、`address.ts` の階層の数を変えると共有済み住所が無効になる
- 住所: SECT(約3,670字) / FL(AAAA-ZZZZ) / RM(00-99) / W(1-4) / S(1-5) / V(01-32) / P(001-400)
