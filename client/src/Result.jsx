import { useEffect, useRef, useState } from 'react'
import { api, fileUrl } from './api'
import Hero from './Hero'
import { Back } from './Icons'
import './styles.css'

const STATUS = { pending: 'Working', answered: 'Answered', failed: 'Failed' }
const STAGES = {
  starting: 'Getting ready...',
  transcribing: 'Listening to your question...',
  thinking: 'Preparing your advice...',
  speaking: 'Recording the voice answer...',
}

export default function Result({ id, onBack }) {
  const [q, setQ] = useState(null)
  const [urls, setUrls] = useState({})
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0) // changing this restarts the loading and checking
  const answerAudioRef = useRef(null)
  const [audioMessage, setAudioMessage] = useState('')

  // Load the question. While it is still pending, check again every 3 seconds.
  useEffect(() => {
    let stopped = false
    let timer
    async function load() {
      try {
        const data = await api.getQuestion(id)
        if (stopped) return
        setQ(data)
        if (data.status === 'pending') timer = setTimeout(load, 3000)
      } catch (e) {
        if (!stopped) setError(e.message)
      }
    }
    load()
    return () => { stopped = true; clearTimeout(timer) }
  }, [id, tick])

  // Download the photo, the recording and the voice answer as temporary local links.
  useEffect(() => {
    if (!q) return
    let stopped = false
    let made = []
    Promise.all([fileUrl(q.photo_file), fileUrl(q.audio_file), fileUrl(q.answer_audio_file)])
      .then(([photo, audio, answerAudio]) => {
        made = [photo, audio, answerAudio]
        if (stopped) { made.forEach((u) => u && URL.revokeObjectURL(u)); return }
        setUrls({ photo, audio, answerAudio })
      })
    return () => { stopped = true; made.forEach((u) => u && URL.revokeObjectURL(u)) }
  }, [q?.photo_file, q?.audio_file, q?.answer_audio_file])

  // Try to play the generated answer as soon as the audio is ready. Browsers
  // may block autoplay until the farmer taps Play, so keep manual controls too.
  useEffect(() => {
    const audio = answerAudioRef.current
    if (!audio || !urls.answerAudio) return
    let stopped = false
    let attempted = false
    const tryAutoplay = async () => {
      if (attempted) return
      attempted = true
      try {
        await audio.play()
        if (!stopped) setAudioMessage('Ana kunna amsa... (Playing answer...)')
      } catch {
        if (!stopped) setAudioMessage('Danna Play don jin amsar. (Tap Play to hear the answer.)')
      }
    }
    audio.addEventListener('canplay', tryAutoplay, { once: true })
    if (audio.readyState >= 3) tryAutoplay()
    return () => {
      stopped = true
      audio.removeEventListener('canplay', tryAutoplay)
    }
  }, [urls.answerAudio])

  async function playAnswer() {
    const audio = answerAudioRef.current
    if (!audio) return
    try {
      audio.currentTime = 0
      await audio.play()
      setAudioMessage('Ana kunna amsa... (Playing answer...)')
    } catch {
      setAudioMessage('Ba a iya kunna sautin ba. (Could not play audio.)')
    }
  }

  async function retry() {
    try {
      await api.retryQuestion(id)
      setQ({ ...q, status: 'pending', error: null, stage: 'starting' })
      setTick((t) => t + 1)
    } catch (e) {
      setError(e.message)
    }
  }

  if (error) return <p className="nl nl-error">{error}</p>
  if (!q) return <div className="ag-spinner" role="status" aria-label="Loading" />

  return (
    <main className="nl">
      <Hero>
        <button type="button" className="ag-ghost ag-back" onClick={onBack}>
          <Back width={18} height={18} /> Koma baya (Back)
        </button>
        <div className="res-head">
          <h1>Sakamako <small>Result</small></h1>
          <span className={`ag-chip ${q.status}`}><i className="dot" />{STATUS[q.status]}</span>
        </div>
      </Hero>

      <div className="pull">
        {urls.photo && <img className="ag-result-photo rise" src={urls.photo} alt="Your crop photo" />}

        <section className="ag-card rise" style={{ '--i': 1 }}>
          <div className="ag-label">Tambayarka <small>Your question</small></div>
          {q.question_text && <p>{q.question_text}</p>}
          {urls.audio && <audio controls src={urls.audio} />}
          {q.transcript && (
            <p className="ag-heard"><span>Abin da muka ji (What we heard)</span>{q.transcript}</p>
          )}
          {!q.question_text && !q.audio_file && <p>Photo only</p>}
        </section>

        <section className="ag-card answer rise" style={{ '--i': 2 }}>
          <div className="ag-label">Amsa <small>Answer</small></div>
          {q.status === 'pending' && !q.answer_text && (
            <p>Muna nazarin tambayarka... <span className="ag-meta">{STAGES[q.stage] || 'Working on your answer...'}</span></p>
          )}
          {q.status === 'failed' && (
            <>
              <p>Could not answer this one.</p>
              {q.error && <p className="ag-meta">{q.error}</p>}
              <button type="button" className="ag-retry" onClick={retry}>Try again</button>
            </>
          )}
          {q.answer_text && <p>{q.answer_text}</p>}
          {urls.answerAudio && (
            <div className="ag-answer-audio">
              <button type="button" className="ag-retry" onClick={playAnswer}>
                Kunna amsa (Play answer)
              </button>
              <audio
                ref={answerAudioRef}
                controls
                preload="auto"
                src={urls.answerAudio}
                onPlay={() => setAudioMessage('Ana kunna amsa... (Playing answer...)')}
                onPause={() => setAudioMessage('')}
                onEnded={() => setAudioMessage('')}
                onError={() => setAudioMessage('Ba a iya loda sautin ba. (Could not load audio.)')}
              />
              {audioMessage && <p className="ag-meta" aria-live="polite">{audioMessage}</p>}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
