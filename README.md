<div align="center">

# 厦大 GTA · 鹭岛新生

**打开浏览器就能逛的厦门大学三校区 3D 开放世界**

[![在线试玩](https://img.shields.io/badge/在线试玩-xmu--gta.tokenpark.top-0E7490?style=for-the-badge)](https://xmu-gta.tokenpark.top)
[![CI](https://github.com/dangzitou/xmu-gta/actions/workflows/ci.yml/badge.svg?style=for-the-badge)](https://github.com/dangzitou/xmu-gta/actions/workflows/ci.yml)

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r188-000000?logo=threedotjs&logoColor=white)
![Blender](https://img.shields.io/badge/Blender-5.2_LTS-EA7600?logo=blender&logoColor=white)
[![Open Issues](https://img.shields.io/github/issues/dangzitou/xmu-gta?label=Issues)](https://github.com/dangzitou/xmu-gta/issues)

<br />

[在线试玩](https://xmu-gta.tokenpark.top) · [实机画廊](#实机画廊) · [剧情共创 (#148)](https://github.com/dangzitou/xmu-gta/issues/148) · [试玩反馈 (#89)](https://github.com/dangzitou/xmu-gta/issues/89) · [操作说明](#操作说明) · [本地开发](#快速开始) · [参与贡献](#参与贡献)

<br />

<img src="docs/previews/xiangan-textures/gate-after.webp" alt="翔安校区东门晴天实机开场画面" width="100%" />

</div>

> 谨以此项目，怀念我在厦门大学信息学院计算机系度过的四年本科时光。
> 走惯了这里的路，吹惯了这里的风。想给这四年留点什么，就把记忆里的校园一点点搭进三维世界里。不求多宏大，只希望多年以后再点开它，还能想起当年刚进校门时的样子。

**厦大 GTA（鹭岛新生）** 是一个非商业开源的 3D 校园漫游项目。三大校区的地形、建筑、道路、植被、角色与载具均按 **1 米制**在完整三维空间内制作与验证，支持第一/第三人称漫游、骑行与校巴接驳、晴/雨/夜天气切换，以及桌面键鼠与手机/平板触控。

[制作规则](AGENTS.md) · [贡献指南](CONTRIBUTING.md) · [AI 协作 Prompt](docs/PROMPTS.md) · [工程管线](docs/WORKFLOW.md) · [制作日志](docs/LOG.md) · [交叉审查](docs/REVIEW.md) · [参考索引](refs/来源.md)

---

## 在线直玩（免安装）

打开浏览器即可进入，支持电脑浏览器及手机/平板横竖屏触控。进入后按 **`M`** 打开接驳/跨校区切换，按 **`Esc` / `P`** 打开暂停菜单（手机端点击顶部「暂停 / 退出」）。

| 校区 | 直达入口 | 亮点地标 |
| :--- | :--- | :--- |
| **翔安校区** | [立即进入 ↗](https://xmu-gta.tokenpark.top/) | 东门广场、敬贤路、南强 1 号线金龙校巴、小白车接驳、德旺图书馆、思源餐厅、八闽园 / 八闽苑 / 气体供应站、西北与东北宿舍、西门信息学院与益海嘉里楼 |
| **思明校区** | [立即进入 ↗](https://xmu-gta.tokenpark.top/?campus=siming) | 群贤校门、嘉庚楼群、颂恩楼、图书馆总馆、芙蓉湖与白鹭、上弦场 / 建南大会堂、白城沙滩、演武大桥、芙蓉隧道步行、海韵园 |
| **马来西亚分校（XMUM）** | [立即进入 ↗](https://xmu-gta.tokenpark.top/?campus=malaysia) | 主校门、百姓大楼与陈嘉庚铜像、小巨蛋水上舞台、芙蓉桥与湖面实时倒影、B1 体育馆与泳池 / 露天球场、西南学术交流中心、互动校园地图（`G`） |

---

## 实机画廊

以下均为引擎实时渲染画面（未贴实景立面照片），完整对比与构建记录见 [docs/REVIEW.md](docs/REVIEW.md)。

### 翔安校区

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/central-axis/engine-day.jpg" alt="翔安德旺图书馆与中轴教学楼群" width="100%" />
      <br /><sub>德旺图书馆与中轴广场</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/xiangan-textures/night-after.webp" alt="翔安东门夜景与校巴车流" width="100%" />
      <br /><sub>东门夜景：金龙校巴、苏 7、公交站与橘猫</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/veh-shuttle/engine-front.webp" alt="翔安一期学生公寓站小白车接驳" width="100%" />
      <br /><sub>一期学生公寓站 · 小白车接驳</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/mobile-controls/xiangan-landscape.jpg" alt="翔安移动端横屏触控界面" width="100%" />
      <br /><sub>手机端横屏触控 HUD（虚拟摇杆 + 交互键位）</sub>
    </td>
  </tr>
</table>

### 思明校区（山海本部 & 海韵园）

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/sm-academic-north/after-panorama.jpg" alt="思明校区山海全境俯瞰" width="100%" />
      <br /><sub>五老峰—上弦场—白城沙滩—演武大桥全境俯瞰</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/sm-qunxian-songen/engine-day.jpg" alt="思明群贤楼群与颂恩楼" width="100%" />
      <br /><sub>群贤楼群、嘉庚铜像与颂恩楼</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/sm-shangxian-baicheng/engine-day.jpg" alt="思明上弦场与建南大会堂" width="100%" />
      <br /><sub>上弦场看台与建南大会堂</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/sm-furong-tunnel/engine-day.jpg" alt="思明芙蓉隧道西口" width="100%" />
      <br /><sub>芙蓉隧道西口（可步行穿越至海韵园）</sub>
    </td>
  </tr>
</table>

### 马来西亚分校（XMUM · 雪邦）

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/my-guide/hud-after.webp" alt="XMUM 主校门与五联主楼群" width="100%" />
      <br /><sub>主校门与五联嘉庚主楼群（右上角可开校园地图）</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/my-kah-kee/front-night.webp" alt="XMUM 百姓大楼前的陈嘉庚铜像夜景" width="100%" />
      <br /><sub>百姓大楼前的陈嘉庚铜像与花坛（夜景）</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/previews/my-furong/bridge-night.webp" alt="XMUM 芙蓉桥夜景与湖面实时倒影" width="100%" />
      <br /><sub>芙蓉桥夜景与湖面实时楼影</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/previews/my-b1-courts/light-basketball-night-after.webp" alt="XMUM B1 体育馆与夜间露天球场" width="100%" />
      <br /><sub>B1 体育馆与夜间露天球场</sub>
    </td>
  </tr>
</table>

<sub>更多实机画面：[翔安八闽苑](docs/previews/xa-baminyuan/README.md) · [气体供应站](docs/previews/xa-supply-station/README.md) · [思明海韵园](docs/previews/sm-haiyun/README.md) · [雪邦小巨蛋](docs/previews/my-furong/README.md) · [雪邦校园地图](docs/previews/my-guide/README.md) · [学术交流中心](docs/previews/my-exchange/README.md)</sub>

---

## 核心特性

- **三校区独立坐标系与真实地形**：翔安东门、思明群贤校门、XMUM 主校门各自作为局部原点，结合开源地图轮廓与高程切片建模，消除跨城大坐标浮点抖动。
- **晴 / 雨 / 夜动态氛围**：一键切换晴天、阵雨、夜晚三种时段天气，联动路面湿地反光、雨线粒子、路灯/窗灯、湖面实时倒影与建筑立面洗墙光。
- **校园载具与交通**：可步行、奔跑、跳跃、拖行李箱，也可骑行自行车/电摩、乘坐金龙 M8 纯电校巴与小白车；敬贤路含动态车流、减速带与斑马线避让。
- **校园生机与角色系统**：新生主角、迎新志愿者阿芷、学生 NPC 人群（含近景表情与简单闲聊），以及白鹭、黑天鹅、橘猫等校园小动物。
- **跨平台体验与存档**：统一暂停菜单（`Esc` / `P`）、本地单槽存档（`K` / `L`）、启动页封面轮播与联机模式入口，适配桌面宽屏、小窗口与手机触控。

---

## 正在征集共创（零代码门槛）

- **[#148 · 剧情系统设计征集](https://github.com/dangzitou/xmu-gta/issues/148)**：当前剧情还只有翔安迎新短线，正在讨论**主线 + 支线 + 校园奇遇/彩蛋**（先讨论拍板，再分拆开发）。
- **[#89 · 真机试玩挑刺](https://github.com/dangzitou/xmu-gta/issues/89)**：直接打开网页玩 10–15 分钟，按模板把别扭的地方单独提 Issue。
- **[#94 · 性能与帧率优化](https://github.com/dangzitou/xmu-gta/issues/94)**：欢迎 Windows / Linux / 核显玩家补充跨设备帧率与绘制数据，不删人减画质地推进优化。

---

## 项目进展

| 区域 | 内容范围 | 当前状态 |
| :--- | :--- | :--- |
| **翔安校区 · 迎新主线** | 东门广场、敬贤路至群贤东路环岛、迎新交接、校巴与小白车、二轮骑行、动态车流 | ✅ 可完整游玩，持续打磨光影、动作与性能 |
| **翔安校区 · 全境扩展** | 起伏地形、主楼群与德旺图书馆、思源餐厅、信院与西门坡地、海洋/环生/医学生科组团、八闽园/八闽苑/气体供应站/高尔夫练习场、一期/二期运动场、西北与东北宿舍 | 🚀 核心片区已上线，持续校准细节与加载帧时 |
| **思明校区 · 山海本部与海韵** | 五老峰—上弦场—白城沙滩—演武大桥地形、群贤—颂恩—图书馆—芙蓉湖核心楼群、建南大会堂、芙蓉隧道步行、海韵园 | 🚀 核心骨架已上线，开放细节与氛围共创 |
| **马来西亚分校（XMUM）** | 雪邦热带丘陵与湖岸、主校门与五联主楼、陈嘉庚铜像、小巨蛋水上舞台与芙蓉桥、B1 体育馆与泳池/球场、西南学术交流中心、宿舍区、校园地图 | 🚀 主体场景已成型，D6 食堂/LY3 等 PR 持续迭代 |
| **剧情与玩法体系** | 主线章节、校友梗支线、拍照打卡与校园奇遇 | 💬 [#148 讨论征集中](https://github.com/dangzitou/xmu-gta/issues/148) |

---

## 操作说明

请在英文输入法下操作。点击画面锁定鼠标视角，按 `Esc` 释放鼠标（仍可用 `E` / `Q` 回应同伴）；带 `Ctrl`、`⌘` 或 `Alt` 的组合键不会触发游戏操作。手机/平板端自动启用左侧虚拟摇杆、右侧滑屏转视角与情境按钮。

| 类别 | 按键 | 功能 |
| :--- | :--- | :--- |
| **移动与视角** | `W` `A` `S` `D` | 行走 / 骑行加速、刹车倒车与转向 |
| | `Shift` / `Space` | 跑步（步行时） / 跳跃（步行时）或刹停（骑行时） |
| | `R` | 自动向前行走，再次按下停止 |
| | 鼠标 / 方向键 | 环视相机视角 |
| | `V` / `B` | 切换第一人称视角 / 回望（骑行停稳后按 `B` 掉头） |
| **交互与载具** | `E` / `Q` | 接受帮助、接回行李或登记 / 谢绝或在交接前取消 |
| | `F` | 借用车辆 / 下车 |
| | `M` | 接驳车站点与跨校区快捷切换 |
| **界面与存档** | `G` | 雪邦打开校园地图；翔安读档后若行李遗失可在空旷处找回 |
| | `T` | 切换天气与时段（晴天 / 阵雨 / 夜晚） |
| | `H` | 隐藏或显示界面 HUD |
| | `K` / `L` | 手动写入本地单槽存档 / 读取当前端口 `localStorage` 存档 |
| | `Esc` / `P` | 打开或关闭暂停菜单（跨校区、设置与退出） |

<sub>在翔安东门松开移动键，靠近志愿者按 `E`。看到“正在收手”时行李即已换手；红棚接回后，等出现“办理新生报到”，再按一次 `E` 登记。</sub>

---

## 快速开始

### 环境要求

- **Node.js** `22+` 与 `npm`
- **Python** `3.9+`（推荐 `3.12+`；检查与打包工具仅使用标准库，地形与材质烘焙脚本依赖见 [requirements-dev.txt](requirements-dev.txt)）
- **Blender** `5.2.2 LTS`（可选，仅在本地重新生成/审计 `.blend` 或运行校准渲染时需要）

### 本地运行与验证

```sh
# 1. 安装前端与构建依赖
npm ci

# 2. 启动本地开发服务器
npm run dev -- --port 5187

# 3. 运行类型检查、单元测试与资产/隐私门禁
npm test

# 4. 构建生产产物并执行 dist 卫生检查
npm run build
npm run preview -- --port 4187
```

macOS 本地试玩也可直接双击运行 [启动.command](启动.command)（基于本地 Python HTTP 服务，关闭终端即停止）。

> [!NOTE]
> [默认主角](docs/WORKFLOW.md#人物精修)来自 `public/char/Arrival.glb`，阿芷使用 [Welcome.glb](docs/previews/arrival-motion/README.md)，行李、其他同伴和备用人物来自 `public/Cast.glb`，克隆后无需额外模型。开发时可选用本地角色，配置和新增校园地块的方法见 [工作流](docs/WORKFLOW.md#角色与地块)。

---

<details>
<summary><b>📁 目录结构（点击展开）</b></summary>

```text
.
├── art/                 # 可编辑 .blend 源文件、资产依赖清单 manifest.json 与打包入口
│   ├── source/          # Blender 参数化建模与程序化材质生成脚本
│   └── library/         # CC0 材质拉取脚本（原始大体积采样文件仅留本地）
├── public/              # 运行时 meshopt 压缩 GLB 模型与无缝 WebP 贴图
├── src/                 # Three.js 运行时引擎、地形、建筑、角色、交通、音效与玩法
├── tools/               # 硬件预算探测、单机任务锁、校准渲染、Blender 审计、受检打包与检查器
├── tasks/               # 面向外部协作者的已审阅固定算力任务定义
├── docs/                # 工作流说明、制作日志、独立交叉审查记录与公开预览截图
├── refs/                # 公开参考资料出处索引与 CC0 数据许可说明
└── tests/               # 场景巡检、运动学验证与框架自动化单元测试
```

</details>

<details>
<summary><b>⚙️ 工程与性能基线（点击展开）</b></summary>

- **空间尺度与多校区坐标系**：`1` Blender 单位 = `1` 米；Blender 内统一 `X` 向北、`Y` 向西、`Z` 向上，导出 glTF 后 `+X` 向北、`−Z` 向西、`+Y` 向上。三大校区各自使用独立局部原点（**翔安校区**：翔安东门中心 → `public/*.glb`；**思明校区**：群贤校门中线 → `public/sm/*.glb`；**马来西亚分校**：XMUM 主校门中线 → `public/my/*.glb`），消除跨城大坐标浮点抖动。路面与行走接触面严禁跟随 30 米 DSM 中的屋顶与树冠起伏。
- **性能诊断线**：默认以 `1920×1080`、`1x` 渲染、`60 FPS`（单帧 `16.7 ms`，P95 警戒 `22 ms`）为目标，可见三角面约 `1.8M`、含阴影绘制调用约 `750` 次作为诊断参考。
- **单机资源保护**：重型 Blender 导出、渲染、网格压缩与浏览器压测统一经 `tools/slot` 串行排队，运行前通过 `npm run budget` 与 `npm run pilot` 校准本机内存/统一内存与磁盘余量。详见 [docs/WORKFLOW.md](docs/WORKFLOW.md)。

</details>

---

## 参与贡献

欢迎校友、同学与开源社区开发者一起打磨：

- **剧情与玩法设计**：到 [#148 剧情系统设计征集](https://github.com/dangzitou/xmu-gta/issues/148) 聊脑洞、补校友梗、定任务线。
- **真机试玩挑刺**：到 [#89 真机试玩](https://github.com/dangzitou/xmu-gta/issues/89) 反馈体验、UI、穿模或性能问题。
- **代码、引擎与三维资产**：认领独立地块或优化任务，提交前请先阅读 **[CONTRIBUTING.md](CONTRIBUTING.md)** 与 **[AGENTS.md](AGENTS.md)**。
- **群友算力协作**：自愿在本地执行 [tasks/catalog.json](tasks/catalog.json) 中已审阅的固定校准或审计小任务并提交结果。

---

## 许可、归属与声明

- **第三方开源组件与数据归属**：
  - 渲染引擎基于 [Three.js](https://threejs.org/)（[MIT License](Three-LICENSE.txt)）。
  - 原创角色头手基础拓扑派生自 MakeHuman Community MPFB2 的 CC0 数据集（详见 [refs/cast/README.md](refs/cast/README.md) 与 [refs/cast/LICENSE.ASSETS.md](refs/cast/LICENSE.ASSETS.md)）。
  - 基础路面与环境贴图由 [Poly Haven](https://polyhaven.com/) CC0 采样经脚本烘焙生成；各资产与第三方模型完整来源及许可登记于 [art/manifest.json](art/manifest.json)、[public/THIRD_PARTY_NOTICES.md](public/THIRD_PARTY_NOTICES.md) 及 [refs/来源.md](refs/来源.md)。
  - 地形与轮廓数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL 1.0）及 Copernicus GLO-30。
  - 本项目不将任何第三方实拍照片用作模型立面贴图；私人授权模型与原始参考照片均严格隔离于公开 Git 历史之外。
- **非商业与商标声明**：本项目为个人发起的非商业开源校园文化与三维图形学实践项目，与厦门大学官方无关，亦与 Rockstar Games / Take-Two Interactive 无任何关联、赞助或授权关系。
