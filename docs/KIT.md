# XmuKit 使用说明

坐标采用游戏里的米制 X、Z，角度为弧度。heading 为 0 时，减速带长边沿 +X，车辆正向沿 −Z。heading 增加到 π/2 后，长边沿 +Z。每个地块把同类摆放合成一次调用，卸载时回收。

```ts
import { scatterKit } from './kit'
import { level } from './site'

const district = await scatterKit([
  {name:'Kit_TreePit', x:12, z:-110},
  {name:'Kit_Tree_Palm', x:12, z:-110},
  {name:'Kit_Bench_Stone', x:12, z:-113, heading:Math.PI/2},
], level)
// 地块离场时调用
district.dispose()
```

默认取翔安 elevation。当前敬贤路平面游戏传 level，其他校区传自己的地表采样函数。树池与树干用同一点。重复节点按网格实例化。dispose 移除实例、碰撞和减速带登记，释放本次 GLB 的几何体和材质，保留引擎共享纹理。

使用 `obstacle(x, z, r, 0, 'restore')` 检查存档位置时，普通设施按常规碰撞处理。在已实现位置恢复的街区，可向 `scatterKit` 传第三个参数 `{ recoverOnLoad: true, tagPrefix: '街区专用前缀' }`。敬贤路样板使用 `Kit_Jingxian_`，在读档后和异步挂载后各检查一次玩家、车身和两轮，遇到重叠时移至 x = −10.6 米的通道。其他地块自行选择安全位置和独立前缀。

| 用途 | 节点名 | 放置说明 |
| --- | --- | --- |
| 乔木 | Kit_Tree_Delonix、Kit_Tree_Delonix_Bloom、Kit_Tree_Camphor、Kit_Tree_Palm | 常绿凤凰木、开花凤凰木、香樟、大王椰 |
| 地被 | Kit_Shrub、Kit_TreePit | 树池边长 1.5 米 |
| 照明 | Kit_Lamp_Single、Kit_Lamp_Dual、Kit_Lamp_Lawn | 单臂伸向 +X，灯罩随夜景发光 |
| 家具 | Kit_Bench_Stone、Kit_Bollard_Stone | 长椅沿 X，正面朝 +Z |
| 路面 | Kit_RoadSlab、Kit_SpeedBump | 独立铺装石板顶高 0.064 米。减速带每段长 1 米，中心对齐路面 |

## 敬贤路夜灯

`jingxianKit()` 从 [jingxianLights.ts](../src/scene/jingxianLights.ts) 读取四根灯杆位置。模型单臂朝 +X，灯罩中心比杆脚多 1.55 米，灯下暖光随路面材质映射。调整灯位时同时复核盲道净空和灯头投影。其他场景调用 `scatterKit()` 沿用灯罩自发光，不会点亮敬贤路。卸载时调用返回的 `dispose()`。

## 路面与车辆

敬贤路沿 Z 从 −2 到 −360 米，石板纵向周期为 3.58/6 米。轮胎在静止时停止微振，最大起伏 2.4 毫米。两处样板各铺 12 个模块，避开斑马线。减速带与物理共用 [bump.json](../src/scene/bump.json)，进深 0.40 米，圆拱高 0.055 米。每根车轴独立采样。把 lift 加到轮胎地表高度，hit 和 seam 用于音效。相机只跟随部分车身位移。行人继续使用原地面。

已摆放的模块自动注册。若其他模型单独使用 registerSpeedBump({x,z,heading,width})，width 是整排横向长度，卸载时调用返回的清理函数。同一处只放一排，接入其他交通包时检查既有位置。

`bumpHeight(x, z)` 返回地表拱高。用 `bumpHeight(x, z, tyre, heading)` 获取轮心抬升量。车辆朝向按弧度传入，省略时按垂直过坎计算。斜过或横向停车时将轮胎截面裁到每个模块的实际宽度，避免轮心刚出边界就落回地面。自行车半径 0.338 米，汽车为 0.335 米。先用 `axleOffsets` 修正俯仰造成的水平位移，再对每根轴调用一次 `wheel` 返回的采样函数，避免重复触发音效。

敬贤路路口的侧向铺装需要传入道路边界和人行道宽度。直路可省略第二个参数，默认石板半宽 5.8 米。每帧的接触计算和车轴投影使用同一朝向。

```ts
import { wheel } from './surface_physics'
import { junction, roadEdge, plan } from './site'

const sample = wheel(0.338, { junction, roadEdge, sidewalk: plan.sidewalk })
// 更新一根车轴，dt 单位为秒
const { lift, hit, seam } = sample(x, z, speed, dt, heading)
```

汽车按玩家到该车轴的平面距离衰减音量，18 米外跳过音效。单次采样同时经过石板缝与拱顶时，优先播放过坎声。

## 重建与复核

先备份手工编辑的源文件。按仓库流程安装依赖、完成校准后运行以下命令。

```sh
tools/slot python3 art/library/fetch.py
tools/slot python3 art/library/derive.py
tools/slot python3 art/source/kit_textures.py
tools/slot blender -b -t 3 --disable-autoexec --python-exit-code 1 -P art/source/xmu_kit.py
npm run audit:blend
npm run pack -- xmu-kit
npm test
```

凤凰木（含开花变体）和香樟的叶簇取自 `art/library/` 的 CC0 透空树叶贴图：`fetch.py` 拉取 Poly Haven 的 `jacaranda_tree`、`island_tree_01` 表面，`derive.py` 把每个叶元件转正、让叶柄落在底边中点，拼成 `leaf_delonix.png` / `leaf_camphor.png` 两张图集入库（多兆的 JPEG 原件保持忽略），`kit_textures.py` 再按放射状复叶规律铺贴成 1024² 叶卡，并做色度校正以贴合场景配色。灌木和棕榈叶按 issue 要求仍由程序生成。所有叶卡在写盘前都用距离变换把 RGB 外扩到全透明区，因此 mip 采样不会压暗轮廓；树皮、石材使用仓库的 CC0 表面贴图。测试从打包的 GLB 读取接地点和圆弧。复看时从借车点往东门方向骑行，前后轮分别压过两条减速带，按 T 切换天气。示例图见[审查记录](REVIEW.md)。
