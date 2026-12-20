import { useCallback, useEffect, useRef, useState } from 'react'
import { encodeWav, toBase64 } from '../../lib/wav'

export const MAX_SECONDS = 30
const MIN_MS = 600
const RATE = 16_000
const BARS = 20

interface Session {
  startedAt: number
  /** Released or cancelled; a microphone that opens after this is closed again. */
  ended: boolean
  stop: () => void
  recorder?: MediaRecorder
}

interface Options {
  /** The recording as base64 WAV; rejects if it could not be read. */
  onAudio: (audio: Promise<string>) => void
  onTooShort: () => void
  onError: (reason: 'denied' | 'failed') => void
}

/** Records while a button is held. Nothing leaves the device here. */
export function useRecorder(options: Options) {
  const session = useRef<Session | null>(null)
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState<number[]>([])

  const finish = useCallback((cancel = false) => {
    const s = session.current
    if (!s) return
    session.current = null
    s.ended = true
    setRecording(false)
    const { recorder } = s
    if (cancel || !recorder || Date.now() - s.startedAt < MIN_MS) {
      s.stop()
      if (!cancel) latest.current.onTooShort()
      return
    }
    const audio = new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }))
      recorder.onerror = () => reject(new Error('recorder'))
      recorder.stop()
    }).finally(s.stop)
    latest.current.onAudio(audio.then(toWav))
  }, [])

  const start = useCallback(async () => {
    if (session.current) return
    const s: Session = { startedAt: Date.now(), ended: false, stop: () => {} }
    session.current = s
    setSeconds(0)
    setLevels([])
    setRecording(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      const wave = new Float32Array(analyser.fftSize)
      const timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(wave)
        const loudness = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length)
        setLevels((l) => [...l, Math.min(1, loudness * 6)].slice(-BARS))
        const elapsed = (Date.now() - s.startedAt) / 1000
        setSeconds(Math.floor(elapsed))
        if (elapsed >= MAX_SECONDS) finish()
      }, 120)
      s.stop = () => {
        window.clearInterval(timer)
        for (const track of stream.getTracks()) track.stop()
        void context.close()
      }
      // Let go while the browser was still asking for permission.
      if (s.ended) return s.stop()
      const recorder = new MediaRecorder(stream)
      recorder.start()
      s.recorder = recorder
      s.startedAt = Date.now()
    } catch (err) {
      s.stop()
      if (s.ended) return
      session.current = null
      setRecording(false)
      latest.current.onError(err instanceof DOMException && err.name === 'NotAllowedError' ? 'denied' : 'failed')
    }
  }, [finish])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') finish(true)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      finish(true)
    }
  }, [finish])

  return { recording, seconds, levels, start, finish }
}

async function toWav(blob: Blob) {
  // Decoding with this context also converts to its sample rate.
  const decoded = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer())
  return toBase64(encodeWav(decoded.getChannelData(0).subarray(0, RATE * (MAX_SECONDS + 1)), RATE))
}
