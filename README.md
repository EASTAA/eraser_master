# VeEraser

一个前后端分离的字幕擦除示例项目：

- 前端：React + Vite + Tailwind + Axios
- 后端：FastAPI + Volcengine Python SDK
- 功能：上传视频、发起字幕擦除任务、轮询处理状态、对比播放原视频与处理结果

## 项目结构

```text
.
├── server/   # FastAPI 服务与火山引擎 VOD 调用
├── web/      # React 前端
└── README.md
```

## 环境要求

- Python 3.10+
- Node.js 18+
- npm 9+

## 环境变量

复制 `server/.env.example` 为 `server/.env`，并按实际账号信息填写：

```bash
cp server/.env.example server/.env
```

```env
VOLC_AK=your_ak
VOLC_SK=your_sk
VOLC_REGION=cn-north-1
VOLC_SPACE_NAME=your_space_name
VOLC_TEMPLATE_ID=your_template_id
VOLC_TASK_KEY=SubtitleEraseRefined
```

说明：

- 当前后端默认采用单任务模式，通过 `StartExecution` 的 `Operation.Task` 发起字幕擦除。
- `VOLC_TASK_KEY` 默认为 `SubtitleEraseRefined`，需要与你在控制台配置的任务键一致。
- `VOLC_TEMPLATE_ID` 目前保留在示例配置中，便于按你的工作流或控制台配置扩展。

## 本地启动

1. 启动后端

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r server/requirements.txt
python server/main.py
```

2. 启动前端

```bash
cd web
npm install
npm run dev
```

默认地址：

- 前端：`http://localhost:5173`
- 后端：`http://localhost:8000`

## API 概览

- `POST /api/upload`：上传视频，返回 `vid`、封面和播放地址
- `POST /api/erase`：发起字幕擦除任务，支持 `auto` 和 `box` 两种模式
- `GET /api/status`：查询任务处理状态，完成后返回原视频与处理后视频地址

## 使用流程

1. 在前端页面选择并上传视频
2. 选择自动模式或手动框选模式
3. 提交擦除任务
4. 等待轮询完成后，在页面中同步对比原视频与处理结果

## 说明

- 代码中兼容了部分 Volcengine SDK 导入路径差异，若本地 SDK 版本不同，可按实际安装版本微调。
- 结果视频地址的获取依赖 `get_play_info` 返回结构，若你的媒资发布策略不同，需要按实际返回值调整解析逻辑。
- 本仓库默认不提交 `.env`、`node_modules`、虚拟环境和缓存文件。
