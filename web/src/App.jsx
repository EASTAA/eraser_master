import React, { useEffect, useRef, useState } from 'react'
import { uploadVideo, startErasure, getStatus } from './lib/api'
import DualSyncedPlayer from './components/DualSyncedPlayer'
import BoxOverlay from './components/BoxOverlay'

export default function App() {
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [vid, setVid] = useState('')
  const [poster, setPoster] = useState('')
  const [mode, setMode] = useState('auto')
  const [box, setBox] = useState(null)
  const [taskId, setTaskId] = useState('')
  const [originalUrl, setOriginalUrl] = useState('')
  const [processedUrl, setProcessedUrl] = useState('')
  const [polling, setPolling] = useState(false)

  const onUpload = async () => {
    if (!file) return
    setUploading(true)
    try {
      const res = await uploadVideo(file)
      setVid(res.vid || '')
      setPoster(res.poster || '')
      setOriginalUrl(res.play_url || '')
    } catch (e) {
      console.error(e)
      alert('上传失败，请检查后端和环境变量')
    } finally {
      setUploading(false)
    }
  }

  const onErase = async () => {
    if (!vid) return alert('请先上传视频')
    try {
      const res = await startErasure({ vid, mode, box })
      setTaskId(res.task_id)
      setPolling(true)
    } catch (e) {
      console.error(e)
      alert('启动任务失败，请检查后端与模板配置')
    }
  }

  useEffect(() => {
    let timer
    if (polling && taskId && vid) {
      timer = setInterval(async () => {
        try {
          const s = await getStatus({ task_id: taskId, vid })
          if (s.status === 'completed') {
            setProcessedUrl(s.processed_url || '')
            setOriginalUrl(s.original_url || originalUrl)
            setPolling(false)
            clearInterval(timer)
          }
        } catch (e) {
          console.error(e)
        }
      }, 2000)
    }
    return () => timer && clearInterval(timer)
  }, [polling, taskId, vid])

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">字幕擦除大师</h1>
        {processedUrl && (
          <a
            href={processedUrl}
            download
            className="px-3 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
          >
            下载处理后视频
          </a>
        )}
      </header>

      <section className="bg-white rounded-lg shadow p-4 space-y-4">
        <div className="flex items-center gap-3">
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button
            onClick={onUpload}
            disabled={!file || uploading}
            className="px-3 py-2 rounded bg-gray-800 text-white disabled:opacity-50"
          >
            {uploading ? '上传中...' : '上传视频'}
          </button>
        </div>

        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="auto" checked={mode==='auto'} onChange={() => setMode('auto')} />
            自动模式
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="box" checked={mode==='box'} onChange={() => setMode('box')} />
            手动选区模式
          </label>
        </div>

        {mode === 'box' && (
          <div className="space-y-2">
            <div className="text-sm text-gray-600">在原视频上拖拽绘制矩形框，自动计算归一化坐标。</div>
            {originalUrl ? (
              <div className="relative w-full max-w-3xl">
                <video src={originalUrl} controls playsInline preload="metadata" />
                {/* Overlay on top of the video */}
                <div className="absolute inset-0">
                  <BoxOverlay onBoxChange={setBox} />
                </div>
              </div>
            ) : (
              <div className="text-sm text-gray-500">上传视频后可在此绘制选区</div>
            )}
            {box && (
              <div className="text-xs text-gray-600">坐标: [{box.map((v) => v.toFixed(3)).join(', ')}]</div>
            )}
          </div>
        )}

        <div>
          <button
            onClick={onErase}
            disabled={!vid}
            className="px-3 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            启动擦除任务
          </button>
        </div>
      </section>

      {originalUrl && processedUrl && (
        <section className="bg-white rounded-lg shadow p-4">
          <DualSyncedPlayer originalUrl={originalUrl} processedUrl={processedUrl} />
        </section>
      )}
    </div>
  )
}
