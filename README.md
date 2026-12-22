# Cube Lab · 三阶魔方实验室

Understand the cube. Don't just memorize it.

[在线体验 / Live demo](https://cube-lab.shapedfawn128.chatgpt.site) · v1.2.2

支持 LBL / CFOP / Roux、253 个公式案例、逐步还原、快速打乱与高速真实转层还原、计时器与本地训练数据。

## Run
Requires Node.js 22.3+ and npm. `npm ci`, `npm run dev`; visit Vite's URL. `npm test` runs verification; `npm run build` creates static `dist/` (with the offline service worker). Deploy `dist` to any static host over HTTPS, including GitHub Pages or Netlify. Relative paths support project subdirectories. Core teaching and solver run in the browser; nothing requires a paid API. For a first offline use, load the site once while online. Device-local records can be exported within settings and the timer separately.
## Input
Drag on a sticker to turn a slice; drag blank space to orbit. Scroll/pinch to zoom. On desktop keyboard R L U D F B M E S X Y Z, Shift for inversion. The formula parser supports brackets, repeats, commutators and conjugates. Use the algorithm ID or notation in Cube Script. The timeline controls operate on exact snapshots.
## Documentation
See PROJECT_PLAN.md, PROGRESS.md, ARCHITECTURE.md, docs/ALGORITHM_VALIDATION.md, TEST_REPORT.md and src/engine/README.md. Mathematical verification checks actual discrete states; browser and physical device validation are separately recorded.

## Roadmap / Improvements
See [docs/ROADMAP.md](docs/ROADMAP.md) for proposed next improvements, limitations, and future work.

## Licensing
Original project source is MIT-licensed when published to GitHub. Third-party components retain their own licenses and notices; see `public/licenses/NOTICE.txt` and `docs/CUBE_TRAINER_LICENSE.txt`.
