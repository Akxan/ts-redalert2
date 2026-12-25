# 3D 画面

[src/engine/view3d](../src/engine/view3d) 用真正的 3D 模型绘制战场，可以 360° 转动、缩放。经典 2D 画面（[src/engine/renderable](../src/engine/renderable)）仍然完整保留，在“选项 → 图形设置 → 战场画面”里切换，对局中也能换。

## 两种画面怎样共存

- 模拟和经典画面照常建立。[Battlefield3D](../src/engine/view3d/Battlefield3D.ts) 打开时，隐藏经典画面的地面、迷雾、痕迹和矿石层，自己绘制这些内容。
- 建立 3D 画面时出错，会自动使用经典画面。
- 特效用 `viewFrame.isSolid` 判断现在是哪一种画面。
- 还没有 3D 模型的东西，在 3D 画面里显示为原来的图像。

## 比例

| 单位 | 数值 |
| --- | --- |
| 1 格 | 256 个世界单位 = 5 米 |
| 1 米 | 51.2 个世界单位 |

大小取自实物，写在 [proportions.ts](../src/engine/view3d/things/proportions.ts)：士兵连同头盔和靴子高 1.88 米。例外很少：动物略大一点，否则看不见；并排停放的车辆以互不重叠为限。

## 一帧怎样画出来

[ViewPipeline.ts](../src/engine/view3d/pipeline/ViewPipeline.ts) 的 `render`，依次是：

| 步骤 | 内容 |
| --- | --- |
| 1. 准备 | 申请着色器，分批上传大图片 |
| 2. 阴影 | 从太阳方向画一张阴影图 |
| 3. 地面 | 地形、积雪、泥、水坑、草。地面像素比物体粗时，先画到自己的图上再铺进来 |
| 4. 物体 | 建筑、车辆、步兵、树木，输出颜色、形状和深度 |
| 5. 光照 | 全屏一次：太阳、环境光、阴影 |
| 6. 灯 | 车灯、火光、爆炸的光 |
| 7. 水 | 海面、河流 |
| 8. 特效 | 粒子、烟、光束，以及经典画面里的图像 |
| 9. 后加的东西 | 必须盖在特效上面的部分 |
| 10. 辉光 | 画质为中或更高时 |
| 11. 热空气 | 让后面的画面扭曲 |
| 12. 输出 | 套上战争迷雾，放大到画布；画质为中或更高时平滑边缘 |

物体和地面的像素大小由 [Sharpness.ts](../src/engine/view3d/pipeline/Sharpness.ts) 决定：显卡来得及就更清楚，来不及就逐级变粗。

## 模型

| 部分 | 文件 | 作用 |
| --- | --- | --- |
| 模型库 | [ModelLibrary.ts](../src/engine/view3d/model/ModelLibrary.ts) | 按名称找模型，按需下载模型包 |
| 解包 | [PackReader.ts](../src/engine/view3d/model/PackReader.ts) | 在后台线程里读取 `public/res/models/*.pack` |
| 摆放 | [FigureField.ts](../src/engine/view3d/model/FigureField.ts)、[FigureBatch.ts](../src/engine/view3d/model/FigureBatch.ts) | 同一模型、同一状态的所有单位合成一次绘制 |
| 姿态 | [PoseTexture.ts](../src/engine/view3d/model/PoseTexture.ts) | 每个活动零件的位置写进一张贴图 |
| 外观 | [things](../src/engine/view3d/things) 里的 `*Skin.ts` | 把游戏对象变成姿态：炮塔转向、履带、旋翼、步兵动作、建筑动画 |
| 管理 | [SkinKeeper.ts](../src/engine/view3d/things/SkinKeeper.ts) | 为画面里的对象建立和回收外观 |
| 下载顺序 | [MatchModels.ts](../src/engine/view3d/MatchModels.ts) | 开局需要的先下载，其余在对局中补上 |

每个模型分三级细节：`core`（远处）、`detail`、`fine`（拉近时）。制作方法见[素材与配方](assets.md)。

颜色用固定的调色板（[MasterPalette.ts](../src/engine/view3d/model/MasterPalette.ts)），每个像素存的是调色板编号和明暗，所以画面保持 8-bit 风格。图片传给显卡后，内存里的数据会释放；之后还要颜色时用 `findColor` 或 `readPaint`，不要读 `picture.image.data`。

## 地面

- 整张地图切成一页一页的贴图（[TerrainGrid](../src/engine/vfx/terrain/TerrainGrid.ts)、[TerrainPage](../src/engine/vfx/terrain/TerrainPage.ts)）。履带印、弹坑、泥、雪、血都写进对应的页，所以它们固定在地上，不随镜头滑动。
- 看不见的页可以收起来，再次看到时恢复（[PageMemory.ts](../src/engine/vfx/terrain/PageMemory.ts)）。
- 水的流动和干湿变化在 `TerrainFlow.ts` 里计算。
- 地面着色器是 [landShader.ts](../src/engine/view3d/ground/landShader.ts)，积雪、沙、毒素、岩石裂缝各有自己的片段文件，按需要拼进去。

## 限制

- **每个着色器最多 16 张贴图。** 这是 WebGL 2 保证的最低数量，很多显卡刚好就是 16。地面着色器在弹坑和海岸同时打开时已经用满 16 张：新信息要放进已有贴图的空闲通道，不能再加贴图。
- [ShaderLimits.test.ts](../src/test/rendering/ShaderLimits.test.ts) 数每种组合的贴图，还检查重复定义、保留字和缺少的函数。它不编译 GLSL，所以改了着色器还要看实际画面，或打开 `/?test=glsl`。
- 着色器的组合要尽量少，每一种都要编译。新的组合必须加进预热（[src/engine/gfx/rehearsal](../src/engine/gfx/rehearsal)），新的模型外观要在 [FigureSamples.ts](../src/engine/view3d/model/FigureSamples.ts) 里有样例，否则第一次出现时会卡顿。
- 没有变化的东西不要重算：静止的单位不更新姿态，也不占绘制时间。
- 迷雾下面的东西不画，也不能泄露信息。

## 显卡出错时

浏览器可能收回显卡（驱动重置、显存不足）。[GraphicsHealth](../src/engine/gfx/recovery/GraphicsHealth.ts) 负责发现并恢复，恢复后画质会更谨慎；[FlightRecorder](../src/engine/gfx/recovery/FlightRecorder.ts) 记录出事前的最后几步，用来查原因。

## 常见改动从哪里开始

| 想改什么 | 从这里开始 |
| --- | --- |
| 单位的动作 | `things/VehicleSkin.ts`、`AircraftSkin.ts`、`PersonSkin.ts`、`BuildingSkin.ts` |
| 建筑上的雪、锈、污垢 | `things/Covers.ts`、`things/Grime.ts`、`material/weathering.glsl.ts` |
| 太阳和一天里的时间 | `light/Sun.ts`、`light/dayTime.ts` |
| 灯 | `light/Lamps.ts` |
| 水 | `ground/waterShader.ts`、`ground/shore` |
| 树和草 | `plants`、`ground/MeadowWind.ts` |
| 镜头 | `camera/ViewRig.ts` |
| 房子里的士兵 | `garrison` |
