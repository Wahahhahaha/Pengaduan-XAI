import { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import ComplaintTable from '../../components/complaints/ComplaintTable'

export default function ComplaintsPage({ queueStatuses = [], pageTitle = 'Complaints' }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [regionFilter, setRegionFilter] = useState('All')
  const [officerFilter, setOfficerFilter] = useState('All')
  const [items, setItems] = useState([])
  const [counts, setCounts] = useState({ Semua: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/complaints').then(response => {
      if (!response.ok) throw new Error('Failed to load complaints')
      return response.json()
    }).then(data => { setItems(data.items || []); setCounts(data.counts || { Semua: 0 }) })
      .catch(err => setError(err.message)).finally(() => setLoading(false))
  }, [])

  const statuses = Object.keys(counts).filter(status => status !== 'Semua')
  const visibleStatuses = queueStatuses.length ? queueStatuses : statuses
  const statusLabels = { 'Menunggu Verifikasi': 'Pending Verification', Diverifikasi: 'Verified', Ditugaskan: 'Assigned', 'Dalam Penanganan': 'In Progress', 'Menunggu Konfirmasi': 'Waiting Confirmation', 'Perlu Informasi Warga': 'Needs Citizen Information', Selesai: 'Completed', Ditolak: 'Rejected' }
  const priorityLabels = { Rendah: 'Low', Sedang: 'Medium', Tinggi: 'High', Mendesak: 'Urgent' }
  const priorities = ['All', 'Low', 'Medium', 'High', 'Urgent']
  const regions = useMemo(() => [...new Set(items.map(item => item.location?.trim() || 'Belum diisi'))].sort((a, b) => a.localeCompare(b, 'id')), [items])
  const officers = useMemo(() => [...new Map(items.filter(item => item.assigned_to_email).map(item => [item.assigned_to_email, { email: item.assigned_to_email, name: item.assigned_to_name || item.assigned_to_email }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'id')), [items])
  const filtered = useMemo(() => items.filter(item =>
    (filter === 'All' ? (!queueStatuses.length || queueStatuses.includes(item.status)) : item.status === filter) &&
    (priorityFilter === 'All' || priorityLabels[item.priority] === priorityFilter) &&
    (regionFilter === 'All' || (item.location?.trim() || 'Belum diisi') === regionFilter) &&
    (officerFilter === 'All' || (officerFilter === 'unassigned' ? !item.assigned_to_email : item.assigned_to_email === officerFilter)) &&
    `${item.id} ${item.title} ${item.citizen_name} ${item.location || ''} ${item.assigned_to_name || ''}`.toLowerCase().includes(query.trim().toLowerCase())
  ).map(item => ({ ...item, location: item.location?.trim() || 'Belum diisi', citizen: item.citizen_name, status: statusLabels[item.status] || item.status, priority: priorityLabels[item.priority] || item.priority })), [items, query, filter, priorityFilter, regionFilter, officerFilter, queueStatuses])
  const matchingStatusCount = filter === 'All' ? (queueStatuses.length ? queueStatuses.reduce((sum, status) => sum + (counts[status] || 0), 0) : items.length) : counts[filter] || 0

  const exportCsv = () => {
    const records = [
      ['ID', 'Judul', 'Kategori', 'Wilayah / alamat', 'Pelapor', 'Petugas', 'Status', 'Prioritas', 'Terakhir diperbarui'],
      ...filtered.map(item => [item.id, item.title, item.category, item.location, item.citizen, item.assigned_to_name || 'Belum ditugaskan', item.status, item.priority, item.date]),
    ]
    const csv = '\uFEFF' + records.map(record => record.map(value => {
      const cell = String(value ?? '')
      const safeCell = /^[=+\-@]/.test(cell) ? `'${cell}` : cell
      return `"${safeCell.replace(/"/g, '""')}"`
    }).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    const now = new Date()
    const fileDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    link.download = `pengaduan-${fileDate}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <div className="page-stack">
    {error && <div className="dashboard-notice error">{error}</div>}
    <div className="page-toolbar complaints-toolbar">
      <div className="search-box"><Search size={17} /><input aria-label="Search complaints" placeholder="Search ID, title, reporter, location..." value={query} onChange={event => setQuery(event.target.value)} /></div>
      <select aria-label="Filter complaint status" value={filter} onChange={event => setFilter(event.target.value)}><option value="All">All statuses ({queueStatuses.length ? queueStatuses.reduce((sum, status) => sum + (counts[status] || 0), 0) : items.length})</option>{visibleStatuses.map(status => <option key={status} value={status}>{statusLabels[status] || status} ({counts[status] || 0})</option>)}</select>
      <select aria-label="Filter complaint priority" value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>{priorities.map(priority => <option key={priority}>{priority === 'All' ? 'All priorities' : priority}</option>)}</select>
      <select aria-label="Filter complaint region" value={regionFilter} onChange={event => setRegionFilter(event.target.value)}><option value="All">All locations</option>{regions.map(region => <option key={region} value={region}>{region}</option>)}</select>
      <select aria-label="Filter assigned officer" value={officerFilter} onChange={event => setOfficerFilter(event.target.value)}><option value="All">All officers</option><option value="unassigned">Not assigned</option>{officers.map(officer => <option key={officer.email} value={officer.email}>{officer.name}</option>)}</select>
    </div>
    <div className="panel table-panel full-table">
      <div className="panel-head"><div><h2>{pageTitle}</h2><p>{queueStatuses.length ? 'Review the queue and open a complaint to continue its workflow.' : 'Manage and monitor all public complaints.'}</p></div><button className="outline-btn" onClick={exportCsv} disabled={loading || !filtered.length}><Download size={16} /> Export CSV ({filtered.length})</button></div>
      {loading ? <div className="empty-chart">Loading complaints…</div> : <ComplaintTable rows={filtered} />}
      {!loading && <div className="pagination"><span>Showing <b>{filtered.length}</b> of <b>{matchingStatusCount}</b> complaints</span></div>}
    </div>
  </div>
}
