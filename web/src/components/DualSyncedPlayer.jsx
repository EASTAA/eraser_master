import React, { useEffect, useRef, useState } from 'react'

export default function DualSyncedPlayer({ originalUrl, processedUrl }) {
  const masterRef = useRef(null)
  const slaveRef = useRef(null)
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    const master = masterRef.current
    const slave = slaveRef.current
    if (!master || !slave) return

    const syncTime = () => {
      if (!slave || !master) return
      // Pause slave until buffer is ready
      if (slave.readyState < 2) {
        master.pause()
        return
      }
      setIsSyncing(true)
      slave.currentTime = master.currentTime
      setIsSyncing(false)
    }

    const onPlay = () => {
      if (slave.paused) slave.play().catch(() => {})
      syncTime()
    }
    const onPause = () => {
      if (!slave.paused) slave.pause()
    }
    const onSeeking = () => {
      syncTime()
    }
    const onTimeUpdate = () => {
      // Small drift correction
      const drift = Math.abs(master.currentTime - slave.currentTime)
      if (drift > 0.06 && !isSyncing) {
        syncTime()
      }
    }
    const onRateChange = () => {
      slave.playbackRate = master.playbackRate
    }

    master.addEventListener('play', onPlay)
    master.addEventListener('pause', onPause)
    master.addEventListener('seeking', onSeeking)
    master.addEventListener('ratechange', onRateChange)
    master.addEventListener('timeupdate', onTimeUpdate)

    return () => {
      master.removeEventListener('play', onPlay)
      master.removeEventListener('pause', onPause)
      master.removeEventListener('seeking', onSeeking)
      master.removeEventListener('ratechange', onRateChange)
      master.removeEventListener('timeupdate', onTimeUpdate)
    }
  }, [originalUrl, processedUrl])

  return (
    <div className="space-y-3">
      <div className="flex gap-4">
        <div className="flex-1">
          <div className="text-sm text-gray-600 mb-1">原视频</div>
          <video ref={masterRef} src={originalUrl} controls playsInline preload="metadata" />
        </div>
        <div className="flex-1">
          <div className="text-sm text-gray-600 mb-1">处理后视频</div>
          <video ref={slaveRef} src={processedUrl} controls playsInline preload="metadata" />
        </div>
      </div>
    </div>
  )
}

