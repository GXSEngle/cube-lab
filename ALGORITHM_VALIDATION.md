# Cube Lab · 公式与案例验收
核查日期：2026-12-23。统一参考：白底、黄顶、绿前、红右；输入的公式与起始状态均在这个空间参考下执行。整体转体与镜头转动不等价。

## 数据覆盖

| 分类 | 非完成情况 / 条目 | 在同一状态通过验证的主/备选公式数 |
|---|---:|---:|
| F2L | 41 | 164 |
| OLL | 57 | 252 |
| PLL | 21 | 90 |
| CMLL | 42 | 168 |
| Two-Look OLL | 10（3 棱定向 + 7 角定向） | 41 |
| Two-Look PLL | 6（2 换角 + 4 换棱） | 23 |
| LSE | 15（11 EO + 4 EP） | 15 |
| 基础动作 | 54 | 54 |
| 基础手法 | 4 | 4 |
| 图案 | 3 | 3 |

总计 **253 个条目，814 条主/备选动作序列**；全部 41 个 F2L 另有可执行的左前槽镜像。公式库中的 Two-Look 与完整分类有刻意重复的训练场景，它们不计作新的标准非完成情况。

编号：F2L 使用 SpeedCubeDB 的 1–41 顺序；OLL 使用 01–57 的通行标准编号；PLL 使用 Aa、Ab、E、F、Ga–Gd、H、Ja、Jb、Na、Nb、Ra、Rb、T、Ua、Ub、V、Y、Z；CMLL 使用完整可读的组名与图样名，而非另造无依据的行业编号。基础动作 MOVE-001 为 R，MOVE-002 为 R'，MOVE-003 为 U；TRIGGER-001 为 R U R' U'，TRIGGER-002 为 Sune。所有编号可由同一公式解释器运行。

## 数据来源与授权

- MIT 许可的 [cellonty/cube-trainer v2](https://github.com/cellonty/cube-trainer/tree/v2) 中 lib/data/alg_data.dart 提供独立起始状态和已发布公式。此处只转用数学状态/动作事实，保留 MIT 许可及原版权声明于 [CUBE_TRAINER_LICENSE.txt](./CUBE_TRAINER_LICENSE.txt)。该项目上游标注 F2L/OLL/PLL 为 SpeedCubeDB（OLL 部分及 CubeSkills），CMLL 为 SpeedCubeDB 与 Bradley K. Hobbs，LSE 为 Kian Mansour。
- [J Perm OLL](https://jperm.net/algs/oll) 与 [J Perm PLL](https://jperm.net/algs/pll) 的标准编号和代表算法用于独立身份交叉核查；只保留由己方模拟器推导出的 78 个抽象状态签名（tests/jperm-reference-signatures.json），没有复制其页面文本、图片或代码。
- [CubeSkills OLL](https://www.cubeskills.com/tutorials/oll-algorithms) 与 [PLL](https://www.cubeskills.com/tutorials/pll-algorithms) 核查方法的目标与总数；[Bradley Hobbs CMLL](https://bradleykh.github.io/CubeTools/tutorials/roux/cmll/) 核查 Roux 阶段与 42 类标准；[LSE EO](https://bradleykh.github.io/CubeTools/tutorials/roux/lse-edge-orientation/) 核查 EO 识别目标。
- [Cube Academy 完整 F2L](https://cubeacademy.app/f2l/) 与 [CubingApp CMLL](https://cubingapp.com/algorithms/CMLL) 的公开代表公式用于另一轮独立校验：41/41 F2L、42/42 CMLL。CMLL 对 Forward Slash / Backslash、Front Row / Back Row 等不同文献名称做等价映射，结果完全一致。只保留独立模拟得到的 83 个抽象状态签名（tests/f2l-cmll-reference-signatures.json）。SpeedCubeDB 自身的搜索访问被 robots.txt 限制，未直接查看其原图。

说明、空间识别文字与每段动作后的实际观察均为 Cube Lab 自行生成；原始英文分类标签保留用于查找。

## 双重验证方法

1. 采用独立 Python 离散贴纸模型验证数据：每个贴纸以 (三维格点, 面法向) 为索引，值为所属原始方块与原色。转层仅施加整数旋转。所用模型和应用 TypeScript 逻辑引擎不同，不共用实现。
2. 独立使用 MIT 数据的 setup 生成每个初始状态，而不是把主公式直接求逆当作唯一证据。F2L 起点检查除目标右前两块外的底层和三槽均正确；OLL 前两层正确且顶面未完成；PLL 前两层及顶面正确但全体排列未完成；CMLL 左右两块正确、顶角任务未完成。
3. 主公式与每条备选都从同一个独立起始状态执行。F2L 的结果必须为完整前两层，OLL 必须顶面同色且前两层保留，PLL 必须在最多一次最终 U 对齐后复原，CMLL 须保留左右两个桥且顶角归位（允许最终 U 对齐）。LSE 的收录示例确实解决对应目标。
4. 规范化识别签名：
   - F2L：目标角与目标棱所有贴纸位置和法向，忽略 U 调整，获得 41 个独立签名。
   - OLL：顶面与四侧顶行黄色掩码，忽略 U 旋转，获得 57 个独立签名。
   - PLL：顶层已定向块的各侧颜色顺序，忽略前置及最终 U 对齐，获得 21 个独立签名。
   - CMLL：仅顶角贴纸位置与颜色，忽略前置及最终 U 对齐；获得 42 个独立签名。
5. 独立从 J Perm 的另一组 OLL/PLL 代表算法导出标准状态，进行签名比较。57/57 OLL、21/21 PLL 标准编号完全吻合（处理公式内整体转体与最终 AUF）。再以 Cube Academy、CubingApp 独立公开代表公式分别核对 41/41 F2L 和 42/42 CMLL 的编号/类别。四组标准共 161/161 签名一致。
6. TypeScript 应用引擎第二次完整检验，包含状态合法性、每种案例起点与类别、所有主/备选、F2L 镜像、编号签名、OLL 四种 U 摆放和六种参考颜色自动识别（57×6），基础动作/图案可逆性。对于七个 OCLL 状态及其四种 U 摆放（28 姿态），独立验证 Sune 单公式路线和倒置逐角路线均能完成定向、保留已完成前两层。

## 实际运行

    npm test -- --run tests/algorithms.test.ts

结果：**459/459 tests passed**，1 个测试文件通过（运行约 5.6 s）。该测试文件包含多个公式与多个状态的循环验证，459 是测试用例数而非仅测试 459 条公式。测试没有依赖网络、图片或外部 API。

## 说明与未验证范围

- 四大公式分类的数据签名唯一性、目标及标准名称均通过独立来源校验；尚未对 SpeedCubeDB 的全部原始图示再逐张人工比对，已在可访问的独立资料中验证其编号和状态。
- 每个 F2L 案例都附带独立可执行的前左镜像与至少一个备选算法。左前镜像是不同目标槽状态，不应直接作为右前槽的同状态备选。
- 算法库为参考初始状态的正确性负责；用户在完全不同的状态输入任意公式，仍须识别实际情况与朝向。运行视角、拖拽与移动端渲染是另外的集成/端到端测试，不由本报告的逻辑测试证明。
- 公式的动作段观察与总体意义由 Cube Lab 生成，未声称所有公式都达到竞速最优手法或最短解。
