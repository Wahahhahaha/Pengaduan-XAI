import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ClipboardCheck, FileImage, History, Send, X, UserRound } from 'lucide-react'
import Badge from '../../components/ui/Badge'
import './ComplaintDetailPage.css'
import { useToast } from '../../app/toast'
import ImageCropModal from '../../components/ui/ImageCropModal'

const priorities = ['Low', 'Medium', 'High', 'Urgent']
const nextStatus = { 'Pending Verification': 'Verified', Verified: 'Assigned', Assigned: 'In Progress', 'In Progress': 'Waiting Confirmation', 'Waiting Confirmation': 'Completed' }
const statusLabels = { 'Menunggu Verifikasi': 'Pending Verification', Diverifikasi: 'Verified', Ditugaskan: 'Assigned', 'Dalam Penanganan': 'In Progress', 'Menunggu Konfirmasi': 'Waiting Confirmation', 'Perlu Informasi Warga': 'Needs Citizen Information', Selesai: 'Completed', Ditolak: 'Rejected' }
const citizenSteps = [
  ['Menunggu Verifikasi', 'Laporan diterima dan sedang diperiksa.'],
  ['Diverifikasi', 'Laporan sudah diperiksa dan dinyatakan valid.'],
  ['Ditugaskan', 'Petugas sudah ditunjuk untuk menangani laporan.'],
  ['Dalam Penanganan', 'Petugas sedang menindaklanjuti laporan.'],
  ['Menunggu Konfirmasi', 'Tindak lanjut selesai dan menunggu konfirmasi.'],
  ['Selesai', 'Laporan selesai ditangani.'],
]
const priorityLabels = { Rendah: 'Low', Sedang: 'Medium', Tinggi: 'High', Mendesak: 'Urgent' }
const priorityTone = { Urgent: 'red', High: 'amber', Medium: 'blue', Low: 'neutral' }
const englishStatus = value => statusLabels[value] || value || 'Pending Verification'
const englishPriority = value => priorityLabels[value] || value || 'Medium'

export default function ComplaintDetailPage() {
  const { id } = useParams(); const location = useLocation(); const isCitizen = location.pathname.startsWith('/citizen')
  const [row, setRow] = useState(null); const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [requestingInfo, setRequestingInfo] = useState(false); const [citizenReply, setCitizenReply] = useState(''); const [evidence, setEvidence] = useState(null); const [cropFile, setCropFile] = useState(null); const toast = useToast()
  const [officers, setOfficers] = useState([])
  const [form, setForm] = useState({ status: 'Pending Verification', final_priority: 'Medium', note: '', assignee_email: '' })
  const load = () => fetch(`/api/complaints/${encodeURIComponent(id)}`).then(response => { if (!response.ok) throw new Error('Complaint not found'); return response.json() }).then(data => { setRow(data); setForm({ status: englishStatus(data.status), final_priority: englishPriority(data.final_priority || data.priority), note: '', assignee_email: data.assigned_to_email || '' }); setEvidence(data.resolution_image_data ? { name: 'Resolution evidence', data: data.resolution_image_data } : null) }).catch(err => setError(err.message))
  useEffect(() => { load(); if (!isCitizen) fetch('/api/officers').then(response => { if (!response.ok) throw new Error('Unable to load officers'); return response.json() }).then(data => setOfficers(data.items || [])).catch(() => setOfficers([])) }, [id, isCitizen])
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const saveWorkflow = async targetStatus => {
    const next = targetStatus || nextStatus[form.status]
    if (!next) { toast('This complaint has reached a final status.', 'error'); return }
    if (next === 'Rejected' && form.note.trim().length < 5) { toast('A rejection reason is required.', 'error'); return }
    if (next !== 'Rejected' && form.note.trim().length < 5) { toast('Add a short note about this workflow step (at least 5 characters).', 'error'); return }
    if (next === 'Assigned' && !form.assignee_email) { toast('Select an officer before assigning this complaint.', 'error'); return }
    if (next === 'Waiting Confirmation' && !evidence?.data) { toast('Add a resolution photo before requesting confirmation.', 'error'); return }
    setSaving(true); setError('')
    try {
      const auth = JSON.parse(localStorage.getItem('laporkita-auth') || '{}')
      const response = await fetch(`/api/complaints/${encodeURIComponent(id)}/workflow`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, status: next, evidence_image_data: evidence?.data || '', actor: auth.name || 'Officer' }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Unable to save workflow.')
      toast('Workflow decision saved successfully.'); await load()
    } catch (err) { toast(err.message || 'Unable to save workflow.', 'error') } finally { setSaving(false) }
  }
  const requestInfo = async () => {
    if (form.note.trim().length < 5) { toast('Explain what information the citizen needs to provide.', 'error'); return }
    setRequestingInfo(true)
    try {
      const auth = JSON.parse(localStorage.getItem('laporkita-auth') || '{}')
      const response = await fetch(`/api/complaints/${encodeURIComponent(id)}/request-info`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: form.note, actor: auth.name || 'Officer' }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Unable to request more information.')
      toast('Information request sent to the citizen.'); await load()
    } catch (err) { toast(err.message || 'Unable to request more information.', 'error') } finally { setRequestingInfo(false) }
  }
  const submitCitizenReply = async () => {
    const auth = JSON.parse(localStorage.getItem('laporkita-auth') || '{}')
    if (citizenReply.trim().length < 5) { toast('Please enter at least 5 characters.', 'error'); return }
    setSaving(true)
    try {
      const response = await fetch(`/api/complaints/${encodeURIComponent(id)}/citizen-response`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: auth.email || '', response: citizenReply }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || 'Unable to send your response.')
      setCitizenReply(''); toast('Additional information sent to the officer.'); await load()
    } catch (err) { toast(err.message || 'Unable to send your response.', 'error') } finally { setSaving(false) }
  }
  const back = isCitizen ? '/citizen/complaints' : '/admin/complaints'
  if (error && !row) return <div className="placeholder panel"><h2>{error}</h2><Link className="primary-btn" to={back}>Back to complaints</Link></div>
  if (!row) return <div className="placeholder panel"><p>Loading complaint details…</p></div>
  const displayStatus = row.status === 'Perlu Informasi Warga' ? row.resume_status : row.status
  const activeStep = citizenSteps.findIndex(([status]) => status === displayStatus)
  const timeline = row.events?.length ? [...row.events].reverse() : [{ status: 'Menunggu Verifikasi', note: 'Laporan diterima dan menunggu verifikasi.', actor: 'Sistem', created_at: row.date }]
  return <div className="panel detail-page">
    <Link className="link-btn" to={back}>← Back</Link>
    <div className="detail-header"><div><Badge tone={englishStatus(row.status) === 'Completed' ? 'green' : ['Pending Verification', 'Needs Citizen Information'].includes(englishStatus(row.status)) ? 'amber' : 'blue'}>{englishStatus(row.status)}</Badge><h3>{row.title}</h3><p className="drawer-description">Reference: {row.id}. {row.description || 'No additional description provided.'}</p></div><Badge tone={priorityTone[englishPriority(row.final_priority || row.priority)] || 'blue'}>{englishPriority(row.final_priority || row.priority)}</Badge></div>
    {isCitizen && <section className="citizen-tracking"><div className="citizen-tracking-heading"><div><span className="eyebrow">REPORT TRACKING</span><h2>{row.status === 'Perlu Informasi Warga' ? 'Action needed from you' : englishStatus(row.status)}</h2><p>{row.status === 'Perlu Informasi Warga' ? 'Petugas membutuhkan informasi tambahan sebelum melanjutkan laporan.' : (citizenSteps.find(([status]) => status === displayStatus)?.[1] || 'Status laporan terbaru.')}</p></div><Badge tone={row.status === 'Selesai' ? 'green' : row.status === 'Perlu Informasi Warga' ? 'amber' : 'blue'}>{englishStatus(row.status)}</Badge></div><div className="citizen-progress" aria-label="Complaint progress">{citizenSteps.map(([status, description], index) => <div className={`citizen-progress-step ${index < activeStep ? 'done' : ''} ${index === activeStep ? 'current' : ''}`} key={status}><span className="citizen-progress-dot">{index < activeStep ? '✓' : index + 1}</span><div><b>{englishStatus(status)}</b><small>{description}</small></div></div>)}</div>{row.status === 'Ditolak' && <div className="citizen-status-callout rejected"><b>Complaint rejected</b><p>{timeline.find(event => event.status === 'Ditolak')?.note || 'See the activity history below for the officer’s reason.'}</p></div>}{row.status === 'Perlu Informasi Warga' && <div className="citizen-status-callout needs-info"><b>Information requested by {timeline.at(-1)?.actor || 'the officer'}</b><p>{timeline.filter(event => event.status === 'Perlu Informasi Warga').at(-1)?.note || 'Please provide the additional information requested by the officer.'}</p><label>Your response<textarea value={citizenReply} onChange={event => setCitizenReply(event.target.value)} placeholder="Write the requested details here…" /></label><button className="primary-btn" onClick={submitCitizenReply} disabled={saving || citizenReply.trim().length < 5}>{saving ? 'Sending…' : <><Send size={15} /> Send information</>}</button></div>}</section>}
    <div className="detail-grid"><div><span className="eyebrow">REPORTER</span><b>{row.citizen_name}</b></div><div><span className="eyebrow">CATEGORY</span><b>{row.category}</b></div><div><span className="eyebrow">LOCATION</span><b>{row.location || 'Not provided'}</b></div><div><span className="eyebrow">AI RECOMMENDATION</span><Badge tone={priorityTone[englishPriority(row.ai_priority || row.priority)] || 'blue'}>{englishPriority(row.ai_priority || row.priority)}</Badge></div><div><span className="eyebrow">ASSIGNED OFFICER</span><b>{row.assigned_to_name || 'Not assigned yet'}</b></div></div>
    {(row.image_data || row.resolution_image_data) && <section className="detail-evidence"><h2><FileImage size={17} /> Report and resolution evidence</h2><div>{row.image_data && <figure><img src={row.image_data} alt="Evidence submitted with complaint" /><figcaption>Evidence from citizen</figcaption></figure>}{row.resolution_image_data && <figure><img src={row.resolution_image_data} alt="Photo showing completed repair or response" /><figcaption>Resolution evidence</figcaption></figure>}</div></section>}
    {!isCitizen && form.status === 'Needs Citizen Information' && <div className="citizen-status-callout needs-info"><b>Waiting for the citizen</b><p>The complaint will return to {englishStatus(row.resume_status)} when the citizen replies.</p></div>}
    {!isCitizen && !['Completed', 'Rejected', 'Needs Citizen Information'].includes(form.status) && <div className="workflow-panel"><div className="panel-head"><div><h2><ClipboardCheck size={17} /> Verification & follow-up</h2><p>{form.status === 'Pending Verification' ? 'Review the report, confirm priority, and add your verification note.' : `Next step: ${nextStatus[form.status]}. Add a note for the activity log.`}</p></div></div><div className="workflow-fields"><div className="workflow-field workflow-status-field"><span>Current status</span><strong>{form.status}</strong><small>Next step: {nextStatus[form.status] || 'Final status'}</small></div><div className="workflow-field"><span>Final priority</span><select value={form.final_priority} disabled={form.status !== 'Pending Verification'} onChange={event => update('final_priority', event.target.value)}>{priorities.map(priority => <option key={priority}>{priority}</option>)}</select>{form.status !== 'Pending Verification' && <small className="field-help">Locked after verification</small>}</div>{(form.status === 'Verified' || (!row.assigned_to_email && ['Assigned', 'In Progress'].includes(form.status))) && <div className="workflow-field"><span><UserRound size={14} /> Assign to officer</span><select value={form.assignee_email} onChange={event => update('assignee_email', event.target.value)}><option value="">Select an active officer</option>{officers.map(officer => <option key={officer.email} value={officer.email}>{officer.name}</option>)}</select>{!officers.length && <small className="field-help">No active officer accounts found.</small>}</div>}</div>{form.status === 'In Progress' && <div className="evidence-upload"><span>Resolution evidence (required to request confirmation)</span><label className="photo-input"><FileImage size={18} /><span>{evidence ? evidence.name : 'Choose a resolution image (max 5 MB)'}</span><input type="file" accept="image/*" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; if (!file.type.startsWith('image/')) return toast('Please select an image file.', 'error'); if (file.size > 5 * 1024 * 1024) return toast('Image size must be 5 MB or less.', 'error'); setCropFile(file) }} /></label>{evidence && <span className="photo-preview"><img src={evidence.data} alt="Resolution evidence preview" /><button type="button" aria-label="Remove evidence" onClick={() => setEvidence(null)}><X size={15} /></button></span>}{cropFile && <ImageCropModal file={cropFile} onCancel={() => setCropFile(null)} onApply={result => { setEvidence(result); setCropFile(null) }} />}</div>}<div className="workflow-note"><span>Action note / change reason</span><textarea value={form.note} onChange={event => update('note', event.target.value)} placeholder="Example: Verified the report. Repairs started at Jalan Melati." /></div><div className="workflow-actions"><button className="primary-btn" onClick={() => saveWorkflow()} disabled={saving || !nextStatus[form.status] || ((form.status === 'Verified' || form.status === 'Assigned' || form.status === 'In Progress') && !form.assignee_email && !row.assigned_to_email) || (form.status === 'In Progress' && !evidence?.data)}><Send size={15} /> {saving ? 'Saving…' : `Move to ${nextStatus[form.status]}`}</button><button className="reject-btn" onClick={() => saveWorkflow('Rejected')} disabled={saving}>Reject complaint</button><button className="outline-btn" onClick={requestInfo} disabled={saving || requestingInfo || form.note.trim().length < 5}>{requestingInfo ? 'Sending request…' : 'Request more information'}</button></div></div>}
    <div className="timeline-panel"><h2><History size={17} /> {isCitizen ? 'Progress and officer notes' : 'Workflow history'}</h2>{timeline.map((event, index) => <div className="timeline-item" key={`${event.created_at}-${index}`}><span className="timeline-dot" /><div><b>{englishStatus(event.status)}</b><small>{event.created_at || 'Date unavailable'} · {event.actor}</small>{event.note && <p>{event.note}</p>}</div></div>)}</div>
  </div>
}
