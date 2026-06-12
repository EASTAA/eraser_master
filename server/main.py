import os
import json
import tempfile
import shutil
from typing import List, Optional

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv

# Load env
load_dotenv()

app = FastAPI(title="字幕擦除大师 API", version="0.1.0")

origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory task store: run_id -> info
TASKS = {}

VOLC_AK = os.getenv("VOLC_AK")
VOLC_SK = os.getenv("VOLC_SK")
VOLC_REGION = os.getenv("VOLC_REGION", "cn-north-1")
VOLC_SPACE_NAME = os.getenv("VOLC_SPACE_NAME")
VOLC_TEMPLATE_ID = os.getenv("VOLC_TEMPLATE_ID")
VOLC_TASK_KEY = os.getenv("VOLC_TASK_KEY", "SubtitleEraseRefined")


def get_vod_client():
    try:
        # The SDK path may vary by version; these imports are common variants.
        try:
            from volcengine.vod.VodService import VodService  # type: ignore
        except Exception:
            from volcengine.vod.vod_service import VodService  # type: ignore

        vod = VodService()
        vod.set_ak(VOLC_AK)
        vod.set_sk(VOLC_SK)
        # Some SDKs use set_region / set_space_name; adjust if needed.
        if hasattr(vod, "set_region"):
            vod.set_region(VOLC_REGION)
        if hasattr(vod, "set_space_name") and VOLC_SPACE_NAME:
            vod.set_space_name(VOLC_SPACE_NAME)
        return vod
    except Exception as e:
        print("Vod SDK init error:", e)
        raise HTTPException(status_code=500, detail="Vod SDK 未正确安装或初始化失败")


class EraseRequest(BaseModel):
    vid: str
    mode: str = Field("auto", pattern="^(auto|box)$")
    box: Optional[List[float]] = None  # [x, y, w, h] normalized


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    if not VOLC_SPACE_NAME:
        raise HTTPException(status_code=400, detail="缺少 VOLC_SPACE_NAME 配置")

    vod = get_vod_client()

    # Save upload to temp file for SDK upload
    suffix = os.path.splitext(file.filename or "video.mp4")[1] or ".mp4"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp_path = tmp.name
        content = await file.read()
        tmp.write(content)

    try:
        # SDK request shape can differ by version; using common pattern.
        try:
            from volcengine.vod.models.request.request_vod_upload_media import VodUploadMediaRequest  # type: ignore
        except Exception:
            VodUploadMediaRequest = None

        if VodUploadMediaRequest:
            req = VodUploadMediaRequest()
            # Common fields
            req.SpaceName = VOLC_SPACE_NAME
            req.FilePath = tmp_path
            # Optional: Title / FileExtension etc.
            # Upload
            resp = vod.upload_media(req)
        else:
            # Fallback to helper if SDK path changed
            resp = vod.upload_media(VOLC_SPACE_NAME, tmp_path)

        # Parse response for vid & poster/play info
        vid = None
        poster = None
        play_url = None
        if isinstance(resp, dict):
            vid = resp.get("Result", {}).get("Vid") or resp.get("Vid")
            poster = resp.get("Result", {}).get("PosterUrl") or resp.get("PosterUrl")
            play_url = resp.get("Result", {}).get("PlayUrl") or resp.get("PlayUrl")

        if not vid:
            # Try get_play_info by file name or fallback
            pass

        return {"vid": vid, "poster": poster, "play_url": play_url}
    except Exception as e:
        print("Upload error:", e)
        raise HTTPException(status_code=500, detail=f"上传失败: {e}")
    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


@app.post("/api/erase")
async def erase(req: EraseRequest):
    vod = get_vod_client()

    # 构造精细化字幕擦除任务参数，严格遵循“单任务模式”结构
    erasure_params = {
        "Mode": "Auto",
    }
    if req.mode == "box":
        if not req.box or len(req.box) != 4:
            raise HTTPException(status_code=422, detail="box 模式需要 [x,y,w,h] 坐标")
        erasure_params["Mode"] = "Box"
        erasure_params["Box"] = {
            "Rects": [req.box],
        }

    # StartExecution 请求体（单任务模式）
    start_execution_body = {
        "Input": {
            "Type": "Media",
            "Media": {
                "Vid": req.vid,
                "Title": "SubtitleErased_Output",
            },
        },
        "Operation": {
            "Task": {
                # 任务类型键，取自文档，允许通过环境变量调整以适配控制台配置
                VOLC_TASK_KEY: erasure_params,
            }
        },
        # 可选：任务控制配置，按文档需要再扩展
        # "Control": { ... }
    }

    try:
        # 使用 SDK 的 StartExecution 请求；若类名或方法名因版本差异，则回退为通用调用
        try:
            from volcengine.vod.models.request.request_vod_start_execution import VodStartExecutionRequest  # type: ignore
        except Exception:
            VodStartExecutionRequest = None

        if VodStartExecutionRequest:
            sreq = VodStartExecutionRequest()
            # 一些 SDK 直接设置 Body；若无则使用 set_xxx 方法或构造字典
            sreq.Body = json.dumps(start_execution_body, ensure_ascii=False)
            resp = vod.start_execution(sreq)
        else:
            resp = vod.start_execution(start_execution_body)

        # 提取任务 ID（RunId 或 TaskId，依 SDK 返回为准）
        task_id = None
        if isinstance(resp, dict):
            task_id = (
                resp.get("Result", {}).get("RunId")
                or resp.get("TaskId")
                or resp.get("RunId")
            )
        if not task_id:
            raise HTTPException(status_code=500, detail="未获取到任务 ID")

        TASKS[task_id] = {"vid": req.vid}
        return {"task_id": task_id}
    except Exception as e:
        print("Start execution error:", e)
        raise HTTPException(status_code=500, detail=f"启动擦除失败: {e}")


@app.get("/api/status")
async def status(task_id: str, vid: str):
    vod = get_vod_client()
    try:
        # Query execution status for StartExecution 单任务模式
        try:
            from volcengine.vod.models.request.request_vod_get_execution import VodGetExecutionRequest  # type: ignore
        except Exception:
            VodGetExecutionRequest = None

        if VodGetExecutionRequest:
            greq = VodGetExecutionRequest()
            greq.RunId = task_id
            resp = vod.get_execution(greq)
        else:
            resp = vod.get_execution({"RunId": task_id})

        status_val = None
        if isinstance(resp, dict):
            status_val = resp.get("Result", {}).get("Status") or resp.get("Status")

        if status_val and str(status_val).lower() in ("completed", "success", "succeeded"):
            processed_url = None
            original_url = None
            try:
                info = vod.get_play_info({"Vid": vid})
                if isinstance(info, dict):
                    original_url = (
                        info.get("Result", {})
                        .get("PlayInfoList", [{}])[0]
                        .get("MainPlayUrl")
                    ) or info.get("MainPlayUrl")
                    streams = info.get("Result", {}).get("PlayInfoList", [])
                    for s in streams:
                        title = s.get("Title") or s.get("Definition")
                        if title and "SubtitleErased_Output" in str(title):
                            processed_url = s.get("MainPlayUrl") or s.get("PlayURL")
                            break
                    if not processed_url and streams:
                        processed_url = streams[-1].get("MainPlayUrl") or streams[-1].get("PlayURL")
            except Exception as e:
                print("get_play_info error:", e)

            return {
                "status": "completed",
                "original_url": original_url,
                "processed_url": processed_url,
            }

        return {"status": status_val or "running"}
    except Exception as e:
        print("Status error:", e)
        raise HTTPException(status_code=500, detail=f"查询状态失败: {e}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
