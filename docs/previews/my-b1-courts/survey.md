# 雪邦 · B1 南侧体育区落位核查

[问题 #77](https://github.com/dangzitou/xmu-gta/issues/77) 提到的体育馆位于游戏坐标 (266, 303)。[初版制作记录](../my-academic-sports/README.md)把它列为按功能区试排的建筑。对照校方航拍和公开地图，原版体育馆主体有 **85.5%** 落在网球和排球用地。压到东南侧篮球用地的则是游戏泳池，水面全部落在该地块内。

![左为雪邦公开地图，右为原版游戏俯视图。B1 南侧从西到东依次为网球和排球用地，南排为足球及篮球用地，最南端可见田径场。](survey.svg)

右图固定在 [52808b0](https://github.com/dangzitou/xmu-gta/commit/52808b0576eb6dd288dd3568df8845caf598f9be)。两图北向上、比例一致，虚线便于对齐。右图只画核查对象，田径场、看台和西南草地用于定位。草地虚线沿用左图边界，不能据空白处判断游戏中的植被覆盖。

## 校方资料与现场特征

- [马校校区图](https://www.xmu.edu.my/sites/default/files/2025-09/XMUM%20CAMPUS%20MAP%20%28SEPT%202025%29.png)（2025 年 9 月版）把 B1 和田径场之间标为室外球场，列有五人制足球、网球、排球和篮球。[2026 学生手册](https://www.xmu.edu.my/sites/default/files/2025-10/Xmum%20Student%20Book%202026%20%282%29.pdf#page=69)第 18.1 节（印刷页 65）也列有室外排球、网球以及室内外篮球。
- [校方招生册第 7 页](https://www.xmu.edu.my/sites/default/files/2026-12/General%20Booklet_0.pdf#page=7)（2026 年 12 月文件）中部航拍可同时辨认湖面、B1 南立面、楼前停车区、露天球场和跑道。右下图可见场地围网。照片未注明拍摄日期，不能据此确定围网每个开口或球场最新划线。
- [马校住宿服务页](https://www.xmu.edu.my/campus-life/accommodation-services)将室内运动中心、健身房和泳池列在 B1 的 Level 3。[厦大新闻网十周年回顾](https://news.xmu.edu.cn/info/1006/525132.htm)（2026-05-26）的学生活动中心外景组图可见楼上泳池。[校方招生册第 11 页](https://www.xmu.edu.my/sites/default/files/2026-05/XMUM%20General%20Booklet.pdf#page=11)（2026 年 5 月文件）左下方照片可见泳池上方的浅色顶棚和深色支架。

这些资料支持把 B1 上层的体育设施与楼南露天球场分开处理。现有材料未给出楼内精确平面、结构尺寸或整座校园的场馆清单。校方图像仅供比对，本页只提供链接。

## 平面交叠

按原版 [Blender 生成脚本](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/art/source/my_academic_sports.py)、[发布模型](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/public/my/AcademicSports.glb) 和[碰撞数据](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/src/scene/MY_AcademicSports.json) 分开核对。下表比例的分母是每一行的游戏投影面积，坐标范围和长度用米，面积用平方米。

| 原版对象 | X 范围（北） | Z 范围（东） | 投影面积 | 与公开地图的交集 | 占原版投影 |
| --- | ---: | ---: | ---: | --- | ---: |
| 体育馆砖墙主体 | 252–280 | 267–339 | 2,016 | 网球 1,452.3，排球 271.9 | 85.5% |
| 体育馆屋面含封边 | 248.60–283.40 | 265.45–340.55 | 2,612.9 | 网球 1,858.5，排球 385.2 | 85.9% |
| 体育馆碰撞区 | 251.5–280.5 | 266.5–339.5 | 2,117 | 网球 1,518.7，排球 296.2 | 85.7% |
| 泳池水面 | 217.5–242.5 | 330–380 | 1,250 | 东南篮球 1,250 | 100% |
| 泳池连同池岸 | 214.5–245.5 | 327–383 | 1,736 | 东南篮球 1,631.4 | 94.0% |
| B1 基座 | 314.15–343.85 | 263.7–368.3 | 3,106.6 | B1 楼座 3,106.6 | 100% |
| 三片篮球场底板 | 213.5–244.5 | 258–325.5 | 1,860 | 足球 1,129.2，中间篮球 529.4 | 89.2% |
| 田径场草坪 | 54–152 | 274.5–335.5 | 5,978 | 田径场内场 5,791.8 | 96.9% |

B1 的地图轮廓约 6,595.5 平方米，原版基座都在其内，折合地图楼座的 **47.1%**。同理，水面覆盖了东南篮球用地的 **72.4%**。这些比例只比较平面位置，无法推算楼层面积。

## 复核方法

1. 按[雪邦局部坐标](../../../refs/terrain/SITES.md)，原点取北纬 2.8294401°、东经 101.7040431°。纬差乘 110577 得 X，经差乘 111184 得 Z。每个图框横向是 Z 170–406，纵向是 X 370–10。SVG 内多边形按 `Z,X` 排列。
2. [项目地块第 25 组](../../../tools/terrain/sites.json)的 B1 与五块球场顶点均与 2026-12-31 [OSM 查询](https://api.openstreetmap.org/api/0.6/map?bbox=101.70594,2.82968,101.70777,2.83302)四舍五入到 0.1 米后的结果一致。以查询时的节点坐标计算面积。B1 和这五个球场的节点最后编辑于 2026-04-19，单看 way 的版本日期无法恢复坐标。
3. 将各地块依次裁到游戏矩形的四条边，按鞋带公式求交集面积。篮球场一行合计三块底板，逐块裁剪，不计中间通道。草坪按生成脚本的 98 × 61 米计算。屋面行的范围是外接框，面积按 `SportsHall_Barrel` 中 `CampusPale` 和 `CampusTiles` 的实际投影并集计算。解码 Meshopt，应用每个节点的世界变换，把投影到 XZ 平面的矩形面片取到毫米，沿 X 分段合并重叠的 Z 区间后再裁剪。
4. 图中三块原版篮球场按[运行时移位](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/src/scene/sepangBatches.ts#L186-L204)后的[场地参数](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/src/scene/sepangSite.ts#L20-L35)绘制，中心为 X 229、Z 268／290.5／315.5，各为 31 × 20 米。体育馆和泳池未应用此移位。图中看台取[原版阶座平面](https://github.com/dangzitou/xmu-gta/blob/52808b0576eb6dd288dd3568df8845caf598f9be/src/scene/MY_TrackStand.json)，田径场取跑道底板和内场草坪。
5. 作为位置敏感性检查，将体育馆主体及水面分别沿 X、Z 各平移 −2 到 +2 米，步长 0.5 米。81 组组合中，主体落在球场内的比例均约为 85.5%，水面为 98.7% 至 100%。平移范围仅用于复算，不能作为地图精度声明。

## 地图来源

平面轮廓 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 使用。OSM 是社区地图，各球场多边形表示一块用地，未必对应单片标准比赛场。该范围没有单独标出的 `barrier=fence`，场界不能直接当成围网。

- 北部为 [B1 · 544590728 v5](https://www.openstreetmap.org/way/544590728)。球场北排为[网球 · 616495459 v2](https://www.openstreetmap.org/way/616495459)和[排球 · 616495460 v3](https://www.openstreetmap.org/way/616495460)。
- 球场南排从西到东为[足球 · 616495461 v2](https://www.openstreetmap.org/way/616495461)、[篮球 · 616495463 v2](https://www.openstreetmap.org/way/616495463)和[篮球 · 616495462 v2](https://www.openstreetmap.org/way/616495462)。
- 周边参照物包括[服务道路](https://www.openstreetmap.org/way/839496741)、停车区（way 616518704 至 616518708）、[草地](https://www.openstreetmap.org/way/616495476)、[跑道](https://www.openstreetmap.org/relation/20504406)、[内场](https://www.openstreetmap.org/way/544542214)和[看台](https://www.openstreetmap.org/way/616496734)。
