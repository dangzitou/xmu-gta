# 制作日志

记录阶段性成果、实测数据、已知问题与交接点。只写入可公开的事实，不包含本机绝对路径或私有参考。

## 2026-12-26 · 通用公交与校巴道具运行时母版

### 已完成
- 在 `src/scene/transit_props.ts` 新增可复用的公交候车亭、校巴站牌、减速带、路障柱和道闸母版。
- 道具使用米制局部坐标、同源地形高程和独立碰撞边界，可通过 `TransitPropPlacement` 在其他校区地块复用。
- 在 `architecture()` 初始化阶段接入默认示例点位，所有道具保持独立命名，便于后续替换为 Blender 资产或调整点位。
- `python tools/check.py --privacy-staged` 通过，未引入本机路径、私有素材或参考照片。
- Windows 验证补充了 `tools/slot.cmd` 与仓库级 `python3.cmd` 入口，框架测试和现有 npm 脚本可复用本机 Python。

### 待完成
- 当前环境未安装 Blender，尚未生成 `PropsTransit.blend`、`PropsTransit.glb` 或 Issue 要求的四角度构建渲染图。
- `npm test`、`npm run build` 与 `python tools/check.py --privacy-staged` 已在 Windows 本机通过；检查仅保留仓库既有的 `nailong-local` 警告。

## 2026-12-26 · 协作与自动化框架补齐

### 已完成
- 完善仓库卫生规则：更新 `.gitignore`（补充 `tests/**/.cache/` 与 `**/.cache/` 忽略，放行 `refs/cast/` 下 CC0 许可说明），新增 `.gitattributes` 与 `requirements-dev.txt`。
- 建立资产依赖清单 [art/manifest.json](../art/manifest.json) 与公开资产基线 [docs/baseline/assets.json](baseline/assets.json)（不包含本地私有 `NaiLong` 及 `public/Jingxian.glb`）。
- 补齐统一工具链：
  - `tools/budget.py` 补充 Windows 内存探测支持。
  - 新增 `tools/pack.py`：串行调用 `inspect_blend.py` 与 `gltf-transform meshopt`，支持基于内容摘要的增量打包、原子替换与 GLB 校验，并拒绝打包 `local-only` 资产。
  - 新增 `tools/check.py`：覆盖清单完整性、隐私与个人路径门禁、GLB 二进制/NaN 检查、基线对比告警与 `dist/` 卫生检查。
  - 新增 `tools/collab.py`：固定协作者任务清单、PNG 帧完整性/缺帧/过期检查与提交结果校验。
- 统一打包入口：`package.json` 补齐 `budget`、`pilot`、`audit:blend`、`pack`、`check`、`collab:tasks` 并接入 `test`/`build`；`art/pack`、`art/source/transport_build.sh`、`tests/arch/bake.sh` 均已委托至 `tools/pack.py`。
- 新增协作规范与模板：[CONTRIBUTING.md](../CONTRIBUTING.md)、[docs/WORKFLOW.md](WORKFLOW.md)、[docs/REVIEW.md](REVIEW.md)、[tasks/README.md](../tasks/README.md)、[tasks/catalog.json](../tasks/catalog.json) 及 `.github/` CI 工作流与 Issue/PR 模板。
- 新增框架单元测试 [tests/framework/test_tools.py](../tests/framework/test_tools.py)。

### 上一阶段（建模中断点，待继续）
- 硬件基线（基准机）：Apple M5（10 线程 CPU，8 核 GPU，16 GiB 统一内存），Blender 5.2.2 LTS，Node v22.23.2；双视角校准渲染（640×400，8 样本）首帧 94.3s（含首次 Metal 编译），第二帧 1.94s。
- 现有 9 个本地 `.blend` 文件只读审计均无报错/警告/高开销修改器/未缓存模拟；其中 8 个公开文件已写入基线。
- 三个建模方向中断位置（本次框架搭建未改动任何模型文件）：
  - **建筑与运动场（`Campus`、`CampusWest`）**：楼下接地、玻璃亮度、植被及东门实测高度（当前按照片比例估 21.57 m）待核实与调整。
  - **车辆（`TransportCycle`、`TransportScooter`）**：电摩细节脚本改写中断，待重跑构建与复验。
  - **人物与动作（`Cast`）**：手部截面诊断脚本 `tests/cast/analyze_hand.py` 已落盘，待继续验证；运行时主角仍指向本地私有 `/NaiLong.glb`，公开版尚未切换至 `Cast.glb`。

### 待发起人确认
1. 公开仓库名称、是否启用 Git LFS（当前公开 `.blend` + `.glb` 约 20 MB，本机未安装 `git-lfs`）。
2. 何时将运行时 `src/scene/engine.ts` 默认角色切换至公开 `Cast.glb`（以保证公开仓库克隆后开箱可跑）。
3. 首个 Git 基线提交与推送时机。
