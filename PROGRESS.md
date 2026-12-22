# Progress
v1: six integrated workstreams, 63 lessons, 253 library entries, 28 challenge types, 616 tests, strict build. Desktop actual Chrome tests and 5 responsive CSS viewport checks. GPU-disabled environment fallback implemented. See TEST_REPORT.md for verified coverage and remaining limitations; this is a functioning release, not a claim of all 24-section stretch goals.

## V1.1 — Premium rendering
Molded center/edge/corner cap meshes, UV/frosted physical materials, two internal colors, contour highlighting with opt-in gentle focus, shared appearance across modes. 618/618 tests pass; browser regression doc: docs/V1.1_RENDERING.md. No user-state schema reset.

## V1.2 — Persistent scene and brand
Industrial continuous surface geometry, restrained directional clearcoat, one main shared stage and exact shared state across three modes, fixed timeline dock, repeatable real 2.6-second brand opening. Full 621-test suite and actual responsive/browser checks; see docs/V1.2_REGRESSION.md.

- V1.2.1: 恢复完成使用实际状态求解、逐层动画和原时间轴；支持中心方向改变后的求解。622 项测试通过；浏览器实测随机状态 21 步、暂停、单步、继续、还原终点。

- 线上兼容补丁：托管端模块 Worker 初始化失败时，按需加载同一套 min2phase 本地求解引擎；额外验证 13 种状态。623 项自动化测试通过。

- V1.2.2：25 步真实快速打乱和独立快速还原，首尾缓动节奏，无瞬移；普通还原仍保留；625 项测试。浏览器预览验证 25/25 打乱、20/20 快速还原。新增 ROADMAP。
