import { useEffect, useMemo, useState } from 'react'
import { Activity, BrainCircuit, CheckCircle2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import './AIAnalysisPageClean.css'

const priorities = ['Rendah', 'Sedang', 'Tinggi', 'Mendesak']
const priorityTone = { Mendesak: 'red', Tinggi: 'amber', Sedang: 'blue', Rendah: 'neutral' }
const statusText = { 'Menunggu Verifikasi': 'Pending Verification', Diverifikasi: 'Verified', Ditugaskan: 'Assigned', 'Dalam Penanganan': 'In Progress', 'Menunggu Konfirmasi': 'Waiting Confirmation', 'Perlu Informasi Warga': 'Needs Citizen Information', Selesai: 'Completed', Ditolak: 'Rejected' }

export default function AIAnalysisPageClean({ title = 'AI Predictions' }) {
  const [provider, setProvider] = useState(null)
  const [items, setItems] = useState([])
  const [analyses, setAnalyses] = useState({})
  const [feedback, setFeedback] = useState({})
  const [review, setReview] = useState({})
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const responses = await Promise.all([fetch('/api/ai/provider'), fetch('/api/complaints'), fetch('/api/ai/feedback')])
      if (responses.some(response => !response.ok)) throw new Error('Unable to load AI review data.')
      const [providerData, complaintData, feedbackData] = await Promise.all(responses.map(response => response.json()))
      const complaintItems = complaintData.items || []
      const storedAnalyses = Object.fromEntries(complaintItems.filter(item => item.ai_priority).map(item => [item.id, { provider: item.ai_provider || 'local', priority: item.ai_priority, summary: item.ai_summary, factors: item.ai_factors || [] }]))
      setProvider(providerData)
      setItems(complaintItems)
      setAnalyses(storedAnalyses)
      setFeedback(Object.fromEntries((feedbackData.items || []).map(item => [item.complaint_id, item])))
    } catch (loadError) {
      setError(loadError.message || 'Unable to load AI review data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const analyze = async () => {
    if (!items.length) return
    setAnalyzing(true)
    setError('')
    setNotice('')
    const next = { ...analyses }
    let failures = 0
    for (const item of items.slice(0, 10)) {
      try {
        const response = await fetch('/api/ai/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ complaint_id: item.id, title: item.title, category: item.category, location: item.location || '', description: item.description || item.title }),
        })
        if (!response.ok) throw new Error('Analysis failed')
        next[item.id] = await response.json()
      } catch {
        failures += 1
      }
    }
    setAnalyses(next)
    setAnalyzing(false)
    if (failures) setError(`Could not analyze ${failures} complaint${failures === 1 ? '' : 's'}. Other results are still available.`)
    else setNotice('Recommendations updated. Review the factors before recording your decision.')
  }

  const saveFeedback = async (item, decision) => {
    const result = analyses[item.id]
    const currentReview = review[item.id] || {}
    const chosenPriority = decision === 'accepted' ? result?.priority : (currentReview.priority || item.final_priority || item.priority)
    const note = currentReview.note || ''
    if (!result) return
    if (decision === 'overridden' && note.trim().length < 5) {
      setError('Add a short reason for changing the AI recommendation (at least 5 characters).')
      return
    }
    if (decision === 'overridden' && chosenPriority === result.priority) {
      setError('Choose a different priority to record a correction.')
      return
    }
    setSavingId(item.id)
    setError('')
    setNotice('')
    try {
      const auth = JSON.parse(localStorage.getItem('laporkita-auth') || '{}')
      const response = await fetch('/api/ai/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaint_id: item.id, decision, chosen_priority: chosenPriority, note, actor: auth.name || 'Petugas' }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Unable to save AI feedback.')
      const saved = { ...data, note, actor: auth.name || 'Petugas', created_at: new Date().toLocaleString('id-ID') }
      setFeedback(current => ({ ...current, [item.id]: saved }))
      setNotice('Officer feedback recorded for model review. Complaint priority and status were not changed.')
    } catch (saveError) {
      setError(saveError.message || 'Unable to save AI feedback.')
    } finally {
      setSavingId('')
    }
  }

  const pending = useMemo(() => items.filter(item => item.status === 'Menunggu Verifikasi').length, [items])
  const analyzedCount = Object.keys(analyses).length
  const modelName = provider?.priority === 'groq' && provider?.groq_configured ? provider.model : 'Local keyword heuristic'

  return <div className="resource-page ai-page">
    <div className="ai-status panel">
      <div className="ai-glow"><Sparkles size={22} /></div>
      <div><Badge tone="purple">DECISION SUPPORT ONLY</Badge><h2>{title}</h2><p>AI suggestions explain possible priority signals. An officer reviews the evidence and owns the final decision; analysis never changes complaint status or priority.</p></div>
      <Badge tone={provider?.priority === 'groq' && provider?.groq_configured ? 'green' : 'amber'}>{provider?.priority === 'groq' && provider?.groq_configured ? 'Groq Active' : 'Local Fallback'}</Badge>
    </div>

    <div className="ai-panels">
      <div className="panel"><ShieldCheck size={20} /><h2>Officer Queue</h2><strong>{pending} complaints</strong><p>Waiting for officer review.</p></div>
      <div className="panel"><Activity size={20} /><h2>Analysis Source</h2><strong>{provider?.priority === 'groq' && provider?.groq_configured ? 'AI model' : 'Local heuristic'}</strong><p>{modelName}</p></div>
      <div className="panel"><BrainCircuit size={20} /><h2>Saved Suggestions</h2><strong>{analyzedCount} of {Math.min(items.length, 10)}</strong><p>Existing recommendations shown without rerunning analysis.</p></div>
    </div>

    <div className="panel ai-analysis-panel">
      <div className="panel-head"><div><h2>Recommendation review</h2><p>Inspect each explanation, then accept it or record a reasoned correction.</p></div><button className="primary-btn" onClick={analyze} disabled={analyzing || loading || !items.length}>{analyzing ? <RefreshCw className="spin" size={16} /> : <Sparkles size={16} />}{analyzing ? 'Analyzing…' : 'Analyze first 10'}</button></div>
      <p className="ai-review-disclaimer">Recording feedback is for model review only. It does not change a complaint’s operational priority or status.</p>
      {error && <div className="dashboard-notice error">{error}</div>}
      {notice && <div className="dashboard-notice success">{notice}</div>}
      {loading ? <div className="empty-chart">Loading complaints…</div> : !items.length ? <div className="empty-chart">No complaints available for analysis.</div> : <div className="ai-result-list">{items.slice(0, 10).map(item => {
        const result = analyses[item.id]
        const savedFeedback = feedback[item.id]
        const currentReview = review[item.id] || {}
        const chosenPriority = currentReview.priority || savedFeedback?.chosen_priority || item.final_priority || item.priority
        return <article className="ai-result" key={item.id}>
          <div className="ai-result-main"><div><span className="eyebrow">{item.id} · {item.category} · {item.location || 'Location not provided'}</span><h3>{item.title}</h3><p>{item.description || 'No description provided.'}</p></div><Badge tone={result ? priorityTone[result.priority] || 'blue' : 'neutral'}>{result ? `AI suggestion: ${result.priority}` : 'Not analyzed'}</Badge></div>
          <div className="ai-result-meta"><span>{statusText[item.status] || item.status}</span><span>Current case priority: <b>{item.final_priority || item.priority || 'Not set'}</b></span>{result?.provider && <span>Source: {result.provider === 'local' ? 'Local heuristic' : result.provider}</span>}</div>
          {result ? <>
            {result.summary && <p className="ai-result-summary">{result.summary}</p>}
            {result.factors?.length ? <div className="ai-factors">{result.factors.map((factor, index) => <span key={`${item.id}-factor-${index}`}><CheckCircle2 size={14} />{factor}</span>)}</div> : <small className="ai-no-factors">No explanation factors were returned. Review the report manually.</small>}
            <div className="ai-review-controls"><div><label htmlFor={`priority-${item.id}`}>Officer correction</label><select id={`priority-${item.id}`} value={chosenPriority} onChange={event => setReview(current => ({ ...current, [item.id]: { ...current[item.id], priority: event.target.value } }))}>{priorities.map(priority => <option key={priority} value={priority}>{priority}</option>)}</select></div><label className="ai-review-note">Reason for correction<textarea value={currentReview.note || ''} onChange={event => setReview(current => ({ ...current, [item.id]: { ...current[item.id], note: event.target.value } }))} placeholder="Required only if you change the suggested priority." /></label><div className="ai-review-actions"><button className="outline-btn" onClick={() => saveFeedback(item, 'accepted')} disabled={savingId === item.id}>{savingId === item.id ? 'Saving…' : 'Accept suggestion'}</button><button className="primary-btn" onClick={() => saveFeedback(item, 'overridden')} disabled={savingId === item.id || chosenPriority === result.priority || (currentReview.note || '').trim().length < 5}>Record correction</button></div></div>
          </> : <small className="ai-no-factors">Run analysis to see a recommendation and its supporting factors.</small>}
          {savedFeedback && <div className="ai-feedback-history"><b>{savedFeedback.decision === 'accepted' ? 'Officer accepted' : 'Officer corrected'} the recommendation</b><span>{savedFeedback.predicted_priority} → {savedFeedback.chosen_priority} · {savedFeedback.actor} · {savedFeedback.created_at}</span>{savedFeedback.note && <p>{savedFeedback.note}</p>}</div>}
        </article>
      })}</div>}
    </div>
  </div>
}
