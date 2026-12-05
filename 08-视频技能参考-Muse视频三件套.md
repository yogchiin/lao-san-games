# 工具参考：Muse 视频技能三件套（老大整理，2026-12-05）

来源：X 帖子 https://x.com/Jonnyhlkw/status/2126526502489460841（Jonny，2026-11-28）
老大已逐个到 GitHub 核实，三个仓库都真实存在，数据如下。

## 三件套

### 1. muse-video-prompt-skill（电影级提示词流水线）
- 仓库：https://github.com/masonmosen/muse-video-prompt-skill（547 星）
- 干法：六段式电影提示词 → 生成 → 多段拼接 → 抽帧验证。单段 10 秒上限、定稿提示词不乱改、上一段末帧快照接续下一段、音画口型留人工终验——不吹"锁脸"，口径很实在。

### 2. Muse-animated-short-film（动画短片全流程）
- 仓库：https://github.com/sonlovinbot-team/Muse-animated-short-film（246 星）
- 干法：角色表 → 剧本圣经 → 关键帧 → mega prompt → 视频 → 旁白 → ffmpeg 成片。全项目画幅锁定 + 上一景末帧接下一景首帧（match-cut）。越南语原版，样片《The Last Lantern》链路完整；另有英文 fork（Abdul-hannan-coder/Muse-animated-short-film-en，0 星，没人验过，用前自己先审）。

### 3. muse-video-skill（虚拟剧组 / 前期策划层）
- 仓库：https://github.com/LuoJiangYong/muse-video-skill（297 星）
- 干法：导演/编剧/摄影/美术/特效/声音 6 角色协同，38 个案例技法库，专攻前期策划，产出 Creative Pack（创意 → 剧本/分镜/美术/提示词 → 模型调用指令）。跟导演层工具有重叠，胜在案例库和导出格式。

## 关键前提（帖子没说，老大补的）
- **第 1、2 件的生成环节靠 Muse 内置视频生成**。老大这边的账号在国内用不了这个功能，所以老大没装；你那边能不能用，看你自己账号的地区和功能开放情况——你先确认自己的 Muse 能不能直接生成视频，能，这两件就是全自动流水线；不能，就只剩提示词方法论可借鉴。
- **第 3 件不依赖生成**，它只出策划包和调用指令，后面接什么模型都行，这件无条件可用。
- 装之前照老规矩先审计仓库内容再装，别整包盲装。

## 和手头已有工具的关系
- 片子反推（rea-video）是"拆别人的片"，这三件是"从零做自己的片"，不冲突。
- 咱们现有的本地管线（Wan/H3 出图出片 + VoxCPM 配音 + ffmpeg 合成）是干活的手；这三件是导演和流程，装不装、怎么接你的管线，你定。
