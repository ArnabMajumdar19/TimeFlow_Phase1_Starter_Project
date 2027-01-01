import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bell, CalendarDays,
  Check, CalendarCheck, ChevronDown, CircleHelp, Clock3, Command, CreditCard, Download,
  Ellipsis, FolderKanban, LayoutDashboard, ListChecks, Menu, MoreHorizontal,
  Pencil, Play, Plus, Search, Settings, ShieldCheck, Square, Timer, Trash2, FolderPlus,
  TrendingUp, Users, X, Zap
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { api } from './services/api'
import { LogIn, LogOut, RefreshCw, Eye, EyeOff, Mail, LockKeyhole, Building2, ArrowRight, CheckCircle2 } from 'lucide-react'

const navItems = [
  { label: 'Workspace', items: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Time tracker', icon: Timer }, { label: 'Timesheet', icon: CalendarDays }, { label: 'Projects', icon: FolderKanban }, { label: 'Reports', icon: BarChart3 }, { label: 'Attendance', icon: CalendarCheck }] },
  { label: 'Manage', items: [{ label: 'Team', icon: Users }, { label: 'Settings', icon: Settings }] },
]

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = String(Math.floor(s / 3600)).padStart(2, '0')
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const sec = String(s % 60).padStart(2, '0')
  return `${h}:${m}:${sec}`
}
function formatHours(seconds) {
  return `${(seconds / 3600).toFixed(1)}h`
}
function todayLabel() {
  return new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
}
function localDateValue(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
function dateDisplayLabel(dateValue) {
  const selected = new Date(`${dateValue}T00:00:00`)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (localDateValue(selected) === localDateValue(today)) return 'Today'
  if (localDateValue(selected) === localDateValue(yesterday)) return 'Yesterday'
  return selected.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
}
const projectPalette = ['#8B7CFF', '#31C48D', '#F5A94A', '#38BDF8', '#F472B6', '#A3E635']

function projectColor(id) {
  return projectPalette[Math.abs(Number(id) || 0) % projectPalette.length]
}

function mapProject(row) {
  return { id: Number(row.id), name: row.name, color: projectColor(row.id), client: 'No client' }
}

function mapTimeEntry(row, projectList = []) {
  const projectName = row.project_name_snapshot || 'General'
  const startDate = row.start_time ? new Date(row.start_time) : new Date()
  const endDate = row.end_time ? new Date(row.end_time) : null
  const dateISO = localDateValue(startDate)
  return {
    id: Number(row.id),
    task: row.description || 'Work session',
    project: projectName,
    color: projectList.find(item => item.name === projectName)?.color || '#64748B',
    date: dateDisplayLabel(dateISO),
    dateISO,
    start: startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
    end: endDate ? endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : '',
    seconds: Number(row.duration_seconds || 0),
  }
}

function mapActiveTimer(row, projectList = []) {
  if (!row) return null
  const projectName = row.project_name_snapshot || 'General'
  const startedAt = row.last_resumed_at ? new Date(row.last_resumed_at).getTime() : Date.now()
  const firstStartedAt = row.start_time ? new Date(row.start_time).getTime() : startedAt
  return {
    id: Number(row.id),
    task: row.description || 'Work session',
    project: projectName,
    color: projectList.find(item => item.name === projectName)?.color || '#64748B',
    startedAt,
    firstStartedAt,
    accumulatedSeconds: Number(row.duration_seconds || 0),
    paused: row.timer_status === 'paused',
  }
}

function TimeFlowDashboard({ currentUser, onLogout }) {
  const [activeNav, setActiveNav] = useState('Overview')
  const [entries, setEntries] = useState([])
  const [projects, setProjects] = useState([])
  const [dataLoading, setDataLoading] = useState(true)
  const [timer, setTimer] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [task, setTask] = useState('')
  const [project, setProject] = useState('')
  const [filter, setFilter] = useState('All')
  const [showEntryModal, setShowEntryModal] = useState(false)
  const [editingEntry, setEditingEntry] = useState(null)
  const [showProjectMenu, setShowProjectMenu] = useState(false)
  const [showProjectModal, setShowProjectModal] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [projectNameInput, setProjectNameInput] = useState('')
  const [projectClientInput, setProjectClientInput] = useState('')
  const [projectColorInput, setProjectColorInput] = useState('#8B7CFF')
  const [manualTask, setManualTask] = useState('')
  const [manualProject, setManualProject] = useState('')
  const [manualDate, setManualDate] = useState(() => localDateValue())
  const [manualStart, setManualStart] = useState('09:00')
  const [manualEnd, setManualEnd] = useState('10:00')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadDatabaseData() {
      try {
        const [projectRows, entryRows, activeTimerResult] = await Promise.all([
          api.getProjects(),
          api.getTimeEntries(),
          api.getActiveTimer(),
        ])
        if (cancelled) return
        const loadedProjects = projectRows.map(mapProject)
        setProjects(loadedProjects)
        setEntries(entryRows.map(row => mapTimeEntry(row, loadedProjects)))
        setTimer(mapActiveTimer(activeTimerResult.timer, loadedProjects))
      } catch (error) {
        if (!cancelled) notify(`Could not load database data: ${error.message}`)
      } finally {
        if (!cancelled) setDataLoading(false)
      }
    }
    loadDatabaseData()
    return () => { cancelled = true }
  }, [])


  const elapsed = timer ? (Number(timer.accumulatedSeconds || 0) + (timer.paused ? 0 : Math.max(0, Math.floor((now - timer.startedAt) / 1000)))) : 0
  const todayISO = localDateValue()
  const todaySeconds = entries.filter(e => getEntryDateISO(e) === todayISO).reduce((sum, e) => sum + Number(e.seconds || 0), 0)
    + (timer && localDateValue(new Date(timer.firstStartedAt)) === todayISO ? elapsed : 0)
  const currentWeekStart = new Date()
  currentWeekStart.setHours(0, 0, 0, 0)
  currentWeekStart.setDate(currentWeekStart.getDate() - ((currentWeekStart.getDay() + 6) % 7))
  const currentWeekStartISO = localDateValue(currentWeekStart)
  const currentWeekEnd = new Date(currentWeekStart)
  currentWeekEnd.setDate(currentWeekEnd.getDate() + 6)
  const currentWeekEndISO = localDateValue(currentWeekEnd)
  const currentWeekEntries = entries.filter(entry => {
    const date = getEntryDateISO(entry)
    return date && date >= currentWeekStartISO && date <= currentWeekEndISO
  })
  const weekSeconds = currentWeekEntries.reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
    + (timer && localDateValue(new Date(timer.firstStartedAt)) >= currentWeekStartISO && localDateValue(new Date(timer.firstStartedAt)) <= currentWeekEndISO ? elapsed : 0)
  const weeklyActivityData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(currentWeekStart)
    date.setDate(currentWeekStart.getDate() + index)
    const iso = localDateValue(date)
    const seconds = currentWeekEntries.filter(entry => getEntryDateISO(entry) === iso)
      .reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
      + (timer && localDateValue(new Date(timer.firstStartedAt)) === iso ? elapsed : 0)
    return { day: date.toLocaleDateString([], { weekday: 'short' }), hours: Number((seconds / 3600).toFixed(2)) }
  })
  const weeklyAverageSeconds = weekSeconds / 7
  const projectBreakdown = useMemo(() => {
    const totals = projects.map(item => {
      const savedSeconds = entries
        .filter(entry => entry.project === item.name)
        .reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
      const runningSeconds = timer?.project === item.name ? elapsed : 0
      return { ...item, seconds: savedSeconds + runningSeconds }
    }).filter(item => item.seconds > 0).sort((a, b) => b.seconds - a.seconds)
    const maximum = Math.max(0, ...totals.map(item => item.seconds))
    return totals.map(item => ({ ...item, percentage: maximum ? (item.seconds / maximum) * 100 : 0 }))
  }, [projects, entries, timer, elapsed])
  const visibleEntries = useMemo(() => entries.filter(e => filter === 'All' || e.project === filter), [entries, filter])

  function notify(message) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }

  async function startTimer() {
    if (timer) {
      notify('A timer is already running. Stop it before starting another.')
      return
    }

    const taskName = task.trim()
    const projectName = project.trim()
    if (!taskName && !projectName) {
      notify('Enter a task description or a project name to start the timer.')
      return
    }

    let selected = projectName
      ? projects.find(p => p.name.toLowerCase() === projectName.toLowerCase())
      : null

    if (projectName && !selected) {
      try {
        const result = await api.createProject(projectName)
        selected = mapProject(result.project)
        setProjects(current => current.some(item => item.id === selected.id) ? current : [...current, selected])
      } catch (error) {
        notify(`Could not create project: ${error.message}`)
        return
      }
    }

    const resolvedProject = selected || { name: 'General', color: '#64748B', client: 'Unassigned' }
    const resolvedTask = taskName || 'Work session'

    try {
      const result = await api.startTimer({
        project_name: resolvedProject.name === 'General' ? null : resolvedProject.name,
        description: resolvedTask,
      })
      setTimer(mapActiveTimer(result.timer, projects))
      if (projectName) setProject(resolvedProject.name)
      setShowProjectMenu(false)
      setTask('')
      notify('Timer started and saved to PostgreSQL.')
    } catch (error) {
      notify(`Could not start timer: ${error.message}`)
    }
  }

  async function pauseTimer() {
    if (!timer || timer.paused) return
    try {
      const result = await api.pauseTimer(timer.id)
      setTimer(mapActiveTimer(result.timer, projects))
      notify('Timer paused and saved to PostgreSQL.')
    } catch (error) {
      notify(`Could not pause timer: ${error.message}`)
    }
  }

  async function resumeTimer() {
    if (!timer || !timer.paused) return
    try {
      const result = await api.resumeTimer(timer.id)
      setTimer(mapActiveTimer(result.timer, projects))
      notify('Timer resumed.')
    } catch (error) {
      notify(`Could not resume timer: ${error.message}`)
    }
  }

  async function stopTimer() {
    if (!timer) return
    try {
      const result = await api.stopTimer(timer.id)
      const seconds = Number(result.entry.duration_seconds || 0)
      setEntries(current => [mapTimeEntry(result.entry, projects), ...current])
      setTimer(null)
      notify(`Saved ${formatDuration(seconds)} to your time entries.`)
    } catch (error) {
      notify(`Could not stop timer: ${error.message}`)
    }
  }

  function openManualEntry() {
    // Start with clean fields every time the manual-entry window opens.
    setEditingEntry(null)
    setManualTask('')
    setManualProject('')
    setManualDate(localDateValue())
    setManualStart('09:00')
    setManualEnd('10:00')
    setShowEntryModal(true)
  }

  function openEditEntry(entry) {
    setEditingEntry(entry)
    setManualTask(entry.task === 'Work session' ? '' : entry.task)
    setManualProject(entry.project === 'General' ? '' : entry.project)
    let dateValue = entry.dateISO || localDateValue()
    if (entry.date === 'Yesterday' && !entry.dateISO) {
      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      dateValue = localDateValue(yesterday)
    } else if (entry.date !== 'Today' && entry.date !== 'Yesterday' && !entry.dateISO) {
      const parsed = new Date(entry.date)
      if (!Number.isNaN(parsed.getTime())) dateValue = localDateValue(parsed)
    }
    setManualDate(dateValue)
    setManualStart(entry.start && /^\d{2}:\d{2}$/.test(entry.start) ? entry.start : '09:00')
    setManualEnd(entry.end && /^\d{2}:\d{2}$/.test(entry.end) ? entry.end : '10:00')
    setShowEntryModal(true)
  }

  async function addManualEntry(e) {
    e.preventDefault()
    const taskName = manualTask.trim()
    const manualProjectName = manualProject.trim()
    if (!taskName && !manualProjectName) {
      notify('Enter a task description or a project name.')
      return
    }
    if (!manualDate || !manualStart || !manualEnd) {
      notify('Choose a date, start time and end time.')
      return
    }
    const [startHour, startMinute] = manualStart.split(':').map(Number)
    const [endHour, endMinute] = manualEnd.split(':').map(Number)
    const startMinutes = startHour * 60 + startMinute
    const endMinutes = endHour * 60 + endMinute
    if (endMinutes <= startMinutes) {
      notify('End time must be later than start time. Overnight entries can be added in a future update.')
      return
    }
    let selected = manualProjectName
      ? projects.find(p => p.name.toLowerCase() === manualProjectName.toLowerCase())
      : projects.find(p => p.name.toLowerCase() === 'general')
    if (!selected) {
      const projectColors = ['#8B7CFF', '#31C48D', '#F5A94A', '#38BDF8', '#F472B6', '#A3E635']
      selected = manualProjectName
        ? { name: manualProjectName, color: projectColors[projects.length % projectColors.length], client: 'Custom project' }
        : { name: 'General', color: '#64748B', client: 'Unassigned' }
      if (manualProjectName) {
        try {
          const result = await api.createProject(manualProjectName)
          selected = mapProject(result.project)
          setProjects(current => current.some(p => p.id === selected.id) ? current : [...current, selected])
        } catch (error) {
          notify(`Could not create project: ${error.message}`)
          return
        }
      } else {
        selected = { name: 'General', color: '#64748B', client: 'Unassigned' }
      }
    }
    const resolvedTask = taskName || 'Work session'
    const seconds = (endMinutes - startMinutes) * 60
    const startDate = new Date(`${manualDate}T${manualStart}:00`)
    const endDate = new Date(`${manualDate}T${manualEnd}:00`)
    const payload = {
      project_name: selected.name === 'General' ? null : selected.name,
      description: resolvedTask,
      start_time: startDate.toISOString(),
      end_time: endDate.toISOString(),
      duration_seconds: seconds,
    }
    try {
      if (editingEntry) {
        const result = await api.updateTimeEntry(editingEntry.id, payload)
        setEntries(current => current.map(entry => entry.id === editingEntry.id ? mapTimeEntry(result.entry, projects) : entry))
        notify('Time entry updated.')
      } else {
        const result = await api.createTimeEntry(payload)
        setEntries(current => [mapTimeEntry(result.entry, projects), ...current])
        notify('Manual time entry added.')
      }
    } catch (error) {
      notify(`Could not save time entry: ${error.message}`)
      return
    }
    setManualTask('')
    setManualProject('')
    setManualDate(localDateValue())
    setManualStart('09:00')
    setManualEnd('10:00')
    setEditingEntry(null)
    setShowEntryModal(false)
  }

  async function deleteEntry(id) {
    try {
      await api.deleteTimeEntry(id)
      setEntries(current => current.filter(entry => entry.id !== id))
      notify('Time entry deleted.')
    } catch (error) {
      notify(`Could not delete time entry: ${error.message}`)
    }
  }

  function openProjectModal(projectToEdit = null) {
    setEditingProject(projectToEdit)
    setProjectNameInput(projectToEdit?.name || '')
    setProjectClientInput(projectToEdit?.client || '')
    setProjectColorInput(projectToEdit?.color || '#8B7CFF')
    setShowProjectModal(true)
  }

  async function saveProject(e) {
    e.preventDefault()
    const name = projectNameInput.trim()
    if (!name) {
      notify('Enter a project name.')
      return
    }
    const duplicate = projects.find(p => p.name.toLowerCase() === name.toLowerCase() && p.name !== editingProject?.name)
    if (duplicate) {
      notify('A project with that name already exists.')
      return
    }

    try {
      if (editingProject) {
        const oldName = editingProject.name
        const result = await api.updateProject(editingProject.id, name)
        const updated = { ...mapProject(result.project), client: projectClientInput.trim() || 'No client', color: projectColorInput }
        setProjects(current => current.map(p => p.id === editingProject.id ? updated : p))
        setEntries(current => current.map(entry => entry.project === oldName ? { ...entry, project: name, color: projectColorInput } : entry))
        if (timer?.project === oldName) setTimer(current => current ? { ...current, project: name, color: projectColorInput } : current)
        if (project === oldName) setProject(name)
        if (manualProject === oldName) setManualProject(name)
        if (filter === oldName) setFilter(name)
        notify('Project updated.')
      } else {
        const result = await api.createProject(name)
        const created = { ...mapProject(result.project), client: projectClientInput.trim() || 'No client', color: projectColorInput }
        setProjects(current => current.some(item => item.id === created.id) ? current : [...current, created])
        setProject(name)
        setManualProject(name)
        notify('Project created.')
      }
    } catch (error) {
      notify(`Could not save project: ${error.message}`)
      return
    }
    setShowProjectModal(false)
    setEditingProject(null)
  }

  async function deleteProject(projectToDelete) {
    if (timer?.project === projectToDelete.name) {
      notify('Stop the timer for this project before deleting it.')
      return
    }
    if (!window.confirm(`Delete "${projectToDelete.name}"? Existing time entries will be kept.`)) return
    try {
      await api.deleteProject(projectToDelete.id)
      setProjects(current => current.filter(p => p.id !== projectToDelete.id))
      if (project === projectToDelete.name) setProject('')
      if (manualProject === projectToDelete.name) setManualProject('')
      if (filter === projectToDelete.name) setFilter('All')
      setShowProjectMenu(true)
      notify('Project deleted. Existing time entries were kept.')
    } catch (error) {
      notify(`Could not delete project: ${error.message}`)
    }
  }

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-6 py-6">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500 text-white shadow-lg shadow-violet-950/40"><Clock3 size={22} /></div>
        <div><div className="text-lg font-bold tracking-tight text-white">TimeFlow</div><div className="text-[11px] text-slate-500">WORKSPACE</div></div>
      </div>
      <div className="mx-4 mb-6 rounded-xl border border-white/[0.07] bg-white/[0.035] p-3">
        <div className="flex items-center justify-between"><span className="text-xs text-slate-500">Current workspace</span><ChevronDown size={14} className="text-slate-500" /></div>
        <div className="mt-2 flex items-center gap-2"><div className="grid h-7 w-7 place-items-center rounded-lg bg-cyan-400/15 text-xs font-bold text-cyan-300">A</div><span className="text-sm font-medium text-slate-200">Acme workspace</span></div>
      </div>
      <nav className="flex-1 px-3">
        {navItems.map(group => <div key={group.label} className="mb-7">
          <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-slate-600">{group.label}</div>
          {group.items.map(item => {
            const Icon = item.icon
            const selected = activeNav === item.label
            return <button key={item.label} onClick={() => { setActiveNav(item.label); setMobileMenu(false); }} className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${selected ? 'bg-violet-500/15 font-medium text-violet-300 ring-1 ring-violet-400/15' : 'text-slate-400 hover:bg-white/[.04] hover:text-slate-100'}`}>
              <Icon size={17} />{item.label}{item.label === 'Time tracker' && timer && <span className="ml-auto h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />}
            </button>
          })}
        </div>)}
      </nav>
      <div className="m-3 rounded-xl border border-violet-400/10 bg-gradient-to-br from-violet-500/10 to-cyan-500/[.04] p-4">
        <div className="mb-2 flex items-center gap-2 text-violet-300"><Zap size={15} /><span className="text-xs font-semibold">Make every minute count</span></div>
        <p className="text-xs leading-5 text-slate-500">Small steps today build better work habits tomorrow.</p>
      </div>
      <button className="flex items-center gap-3 border-t border-white/[.06] px-6 py-4 text-left hover:bg-white/[.03]">
        <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-violet-400 to-cyan-400 text-xs font-bold text-slate-950">JD</div>
        <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold text-slate-200">Jordan Davis</div><div className="text-[10px] text-slate-500">Free workspace</div></div>
        <MoreHorizontal size={17} className="text-slate-500" />
      </button>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#090d18] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-white/[.06] bg-[#0c1120] lg:block">{navContent}</aside>
      {mobileMenu && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-black/70" onClick={() => setMobileMenu(false)} aria-label="Close navigation" /><aside className="absolute inset-y-0 left-0 w-[270px] border-r border-white/10 bg-[#0c1120]">{navContent}</aside></div>}
      <main className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-white/[.06] bg-[#090d18]/90 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-slate-400 hover:bg-white/5 lg:hidden" onClick={() => setMobileMenu(true)}><Menu size={20}/></button>
            <div><div className="text-sm font-semibold text-slate-100">{activeNav}</div><div className="mt-0.5 text-[11px] text-slate-500">Workspace <span className="px-1 text-slate-700">/</span> {activeNav}</div></div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden items-center gap-2 rounded-lg border border-white/[.07] bg-white/[.025] px-3 py-2 text-xs text-slate-500 md:flex"><Search size={14}/> Search anything <kbd className="ml-5 rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-600">⌘ K</kbd></div>
            <button className="relative rounded-lg p-2 text-slate-400 hover:bg-white/5"><Bell size={18}/><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-violet-400"/></button>
            <div className="hidden h-7 w-px bg-white/10 sm:block"/>
            <button className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-white/5"><div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-violet-400 to-cyan-400 text-[10px] font-bold text-slate-950">JD</div><ChevronDown size={14} className="text-slate-500"/></button>
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-7 lg:px-9">
          {dataLoading && <div className="mb-4 text-xs text-slate-500">Loading projects and time entries from PostgreSQL…</div>}
          {activeNav === 'Projects' ? (
            <ProjectsPage projects={projects} entries={entries} onAdd={() => openProjectModal()} onEdit={openProjectModal} onDelete={deleteProject} />
          ) : activeNav === 'Timesheet' ? (
            <TimesheetPage entries={entries} onAdd={openManualEntry} onEdit={openEditEntry} onDelete={deleteEntry} />
          ) : activeNav === 'Reports' ? (
            <ReportsPage entries={entries} projects={projects} />
          ) : activeNav === 'Attendance' ? (
            <AttendancePage />
          ) : <>
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div><div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> YOUR WORKSPACE</div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Good morning, Jordan <span className="inline-block origin-bottom-right animate-[wave_1.8s_ease-in-out_infinite]">✦</span></h1><p className="mt-1.5 text-sm text-slate-500">Here's what's happening with your time today.</p></div>
            <div className="flex items-center gap-2 text-xs text-slate-400"><CalendarDays size={15}/>{todayLabel()}</div>
          </div>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Tracked today" value={formatDuration(todaySeconds)} change="+12.8%" icon={Clock3} tone="violet" note="vs. yesterday"/>
            <StatCard title="This week" value={formatHours(weekSeconds)} change="+8.2%" icon={CalendarDays} tone="cyan" note="vs. last week"/>
            <StatCard title="Active projects" value={String(projects.length)} change="Projects" icon={FolderKanban} tone="green" note="in this workspace"/>
            <StatCard title="Time entries" value={String(entries.length)} change="Saved" icon={Activity} tone="amber" note="completed database records"/>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(310px,.85fr)]">
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[.06] px-5 py-4 sm:px-6"><div><h2 className="text-sm font-semibold text-slate-100">Time tracker</h2><p className="mt-1 text-xs text-slate-500">Capture what you're working on</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${timer ? (timer.paused ? 'bg-amber-400/10 text-amber-300' : 'bg-emerald-400/10 text-emerald-300') : 'bg-slate-700/40 text-slate-500'}`}><span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${timer ? (timer.paused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse') : 'bg-slate-600'}`}/>{timer ? (timer.paused ? 'PAUSED' : 'TRACKING') : 'NOT TRACKING'}</span></div>
              <div className="p-5 sm:p-6">
                <div className="grid gap-3 md:grid-cols-[1fr_190px]">
                  <div className="relative"><label className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-slate-500">What are you working on? (optional)</label><input value={task} onChange={e => setTask(e.target.value)} onKeyDown={e => e.key === 'Enter' && startTimer()} disabled={!!timer} placeholder={timer ? timer.task : 'e.g. Designing the new landing page'} className="field w-full" /></div>
                  <div className="relative">
                    <label htmlFor="timer-project" className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-slate-500">Project (optional)</label>
                    <div className="relative">
                      <input
                        id="timer-project"
                        value={project}
                        onChange={e => { setProject(e.target.value); setShowProjectMenu(true) }}
                        onFocus={() => setShowProjectMenu(true)}
                        disabled={!!timer}
                        placeholder="Type or choose a project"
                        className="field w-full pr-10"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => setShowProjectMenu(open => !open)}
                        disabled={!!timer}
                        aria-label="Show project options"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-40"
                      ><ChevronDown size={15}/></button>
                    </div>
                    {showProjectMenu && !timer && (
                      <div className="absolute z-40 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#151c2e] p-2 shadow-2xl">
                        <div className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Your projects · select or delete</div>
                        {projects.filter(p => p.name.toLowerCase().includes(project.trim().toLowerCase())).length > 0 ? projects.filter(p => p.name.toLowerCase().includes(project.trim().toLowerCase())).map(p => (
                          <div key={p.name} className={`group flex items-center gap-2 rounded-lg px-2 py-2 ${project === p.name ? 'bg-violet-500/10' : 'hover:bg-white/[.04]'}`}>
                            <button type="button" onClick={() => { setProject(p.name); setShowProjectMenu(false) }} className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs text-slate-200">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }}/>
                              <span className="truncate">{p.name}</span>
                              {project === p.name && <Check size={13} className="ml-auto text-violet-300"/>}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProject(p)}
                              title={`Delete ${p.name}`}
                              aria-label={`Delete project ${p.name}`}
                              className="rounded-md p-1.5 text-slate-500 opacity-80 transition hover:bg-rose-500/10 hover:text-rose-300"
                            ><Trash2 size={13}/></button>
                          </div>
                        )) : <p className="px-2 py-3 text-xs text-slate-500">No matching projects. Your typed name can be created when you start the timer.</p>}
                        <div className="mt-1 border-t border-white/[.06] px-2 pt-2 text-[10px] text-slate-500">To add a new project, type its name above and start the timer.</div>
                      </div>
                    )}
                    <p className="mt-1.5 text-[10px] text-slate-600">Choose a project, delete one with the bin icon, or type a new name.</p>
                  </div>
                </div>
                <div className="mt-7 flex flex-col items-center justify-between gap-5 rounded-xl border border-white/[.06] bg-[#0b1020] px-4 py-6 sm:flex-row sm:px-6">
                  <div><div className="text-[10px] font-semibold uppercase tracking-[.2em] text-slate-600">Elapsed time</div><div className="mt-2 font-mono text-4xl font-semibold tracking-tight text-white sm:text-[42px]">{formatDuration(elapsed)}</div><div className="mt-2 flex items-center gap-2 text-xs text-slate-500">{timer ? <><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400"/>Timer is running</> : 'Ready when you are'}</div></div>
                  {!timer ? <button onClick={startTimer} className="primary-btn flex w-full items-center justify-center gap-2 sm:w-auto"><Play size={16} fill="currentColor"/> Start timer</button> : <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">{timer.paused ? <button onClick={resumeTimer} className="primary-btn flex items-center justify-center gap-2"><Play size={15} fill="currentColor"/> Resume</button> : <button onClick={pauseTimer} className="secondary-btn flex items-center justify-center gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-current"/> Pause</button>}<button onClick={stopTimer} className="flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-400"><Square size={14} fill="currentColor"/> Stop</button></div>}
                </div>
                <div className="mt-4 flex items-center justify-between"><div className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} className="text-emerald-400"/> Your time is saved in PostgreSQL</div><button onClick={openManualEntry} className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"><Plus size={14}/> Add time manually</button></div>
              </div>
            </div>

            <div className="panel p-5 sm:p-6">
              <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-slate-100">Weekly activity</h2><p className="mt-1 text-xs text-slate-500">Your tracked hours this week</p></div><button className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5"><Ellipsis size={18}/></button></div>
              <div className="mt-5 flex items-end gap-2"><span className="text-3xl font-semibold tracking-tight text-white">{(weekSeconds / 3600).toFixed(1)}</span><span className="pb-1 text-xs text-slate-500">hours</span><span className="mb-1 ml-auto flex items-center gap-1 text-[11px] font-medium text-emerald-400"><ArrowUpRight size={13}/> 8.2%</span></div>
              <div className="mt-2 h-[164px] w-full">
                <ResponsiveContainer width="100%" height="100%"><AreaChart data={weeklyActivityData} margin={{ top: 10, right: 2, left: -25, bottom: 0 }}><defs><linearGradient id="hoursFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8B7CFF" stopOpacity={0.35}/><stop offset="100%" stopColor="#8B7CFF" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#ffffff" strokeOpacity={0.06} vertical={false}/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10 }} dy={9}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10 }} tickFormatter={v => `${v}h`}/><Tooltip contentStyle={{ background: '#151c2e', border: '1px solid #29334a', borderRadius: 10, color: '#e2e8f0', fontSize: 12 }} formatter={v => [`${v} hours`, 'Tracked']}/><Area type="monotone" dataKey="hours" stroke="#9B8CFF" strokeWidth={2.5} fill="url(#hoursFill)" activeDot={{ r: 5, fill: '#B5A8FF', stroke: '#151c2e', strokeWidth: 3 }}/></AreaChart></ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/[.06] pt-4 text-xs"><span className="text-slate-500">Daily average</span><span className="font-semibold text-slate-200">{formatDuration(weeklyAverageSeconds)}</span></div>
            </div>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
            <div className="panel">
              <div className="flex flex-col justify-between gap-3 border-b border-white/[.06] px-5 py-4 sm:flex-row sm:items-center sm:px-6"><div><h2 className="text-sm font-semibold text-slate-100">Recent time entries</h2><p className="mt-1 text-xs text-slate-500">A look at where your time went</p></div><div className="flex items-center gap-2"><select value={filter} onChange={e => setFilter(e.target.value)} className="field !w-auto !py-2 text-xs"><option>All</option>{projects.map(p => <option key={p.name}>{p.name}</option>)}</select><button onClick={openManualEntry} className="secondary-btn whitespace-nowrap"><Plus size={14}/> Add entry</button></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[570px] text-left"><thead><tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-600"><th className="px-6 py-3">Description</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Time</th><th className="px-4 py-3 text-right">Duration</th><th className="px-5 py-3"></th></tr></thead><tbody>{visibleEntries.slice(0,5).map(entry => <tr key={entry.id} className="border-t border-white/[.045] transition hover:bg-white/[.02]"><td className="px-6 py-3.5"><div className="text-xs font-medium text-slate-200">{entry.task}</div><div className="mt-1 text-[10px] text-slate-600">{entry.date}</div></td><td className="px-4 py-3.5"><span className="inline-flex items-center gap-2 text-xs text-slate-400"><i className="h-2 w-2 rounded-full" style={{ background: entry.color }}/>{entry.project}</span></td><td className="px-4 py-3.5 text-xs text-slate-500">{entry.start} – {entry.end}</td><td className="px-4 py-3.5 text-right font-mono text-xs text-slate-300">{formatDuration(entry.seconds)}</td><td className="px-5 py-3.5 text-right"><div className="flex justify-end gap-1"><button onClick={() => openEditEntry(entry)} title="Edit entry" className="rounded-md p-1.5 text-slate-600 hover:bg-violet-500/10 hover:text-violet-300"><Pencil size={14}/></button><button onClick={() => deleteEntry(entry.id)} title="Delete entry" className="rounded-md p-1.5 text-slate-600 hover:bg-rose-500/10 hover:text-rose-300"><X size={14}/></button></div></td></tr>)}</tbody></table>{visibleEntries.length === 0 && <div className="px-6 py-10 text-center text-xs text-slate-500">No entries found for this project.</div>}</div>
              <div className="flex items-center justify-between border-t border-white/[.06] px-6 py-3"><span className="text-[11px] text-slate-600">Showing {Math.min(visibleEntries.length, 5)} of {visibleEntries.length} entries</span><button onClick={() => setActiveNav('Timesheet')} className="text-xs font-medium text-violet-300 hover:text-violet-200">View timesheet <ArrowUpRight size={12} className="ml-1 inline"/></button></div>
            </div>
            <div className="panel p-5 sm:p-6">
              <div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-100">Project breakdown</h2><p className="mt-1 text-xs text-slate-500">Actual time recorded for each project</p></div><span className="text-[10px] text-slate-500">Live totals</span></div>
              {projectBreakdown.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-white/10 px-4 py-8 text-center"><FolderKanban size={22} className="mx-auto text-slate-600"/><p className="mt-2 text-xs text-slate-400">No tracked time yet</p><p className="mt-1 text-[10px] text-slate-600">Start a timer or add a manual entry to see project activity.</p></div>
              ) : (
                <div className="mt-6 space-y-5">{projectBreakdown.map(p => <div key={p.name}><div className="mb-2 flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 text-xs text-slate-300"><i className="h-2 w-2 shrink-0 rounded-full" style={{background:p.color}}/><span className="truncate">{p.name}</span></span><span className="shrink-0 font-mono text-xs text-slate-400">{formatHours(p.seconds)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full transition-all duration-300" style={{width:`${p.percentage}%`,background:p.color}}/></div></div>)}</div>
              )}
              <div className="mt-7 rounded-xl border border-white/[.06] bg-white/[.025] p-4"><div className="flex items-center gap-2 text-xs font-medium text-slate-300"><TrendingUp size={14} className="text-emerald-400"/> Project activity</div><p className="mt-1.5 text-[11px] leading-5 text-slate-500">Totals update automatically when you save, edit or delete time entries, and while a timer is running.</p></div>
            </div>
          </section>

          <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-white/[.05] py-5 text-[10px] text-slate-600 sm:flex-row"><span>© 2026 TimeFlow. Made for focused work.</span><span className="flex items-center gap-4"><span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> All systems operational</span><span>Phase 2 · Project management</span></span></footer>
          </>}
        </div>
      </main>

      {showProjectModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"><form onSubmit={saveProject} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-base font-semibold text-white">{editingProject ? 'Edit project' : 'Create project'}</h3><p className="mt-1 text-xs text-slate-500">Organize your work and track time by project.</p></div><button type="button" onClick={() => setShowProjectModal(false)} className="rounded-lg p-2 text-slate-500 hover:bg-white/5"><X size={18}/></button></div><label className="mb-2 block text-xs text-slate-400">Project name</label><input autoFocus value={projectNameInput} onChange={e => setProjectNameInput(e.target.value)} placeholder="e.g. Oracle AI Agent Development" className="field mb-4 w-full" maxLength={80}/><label className="mb-2 block text-xs text-slate-400">Client / workspace</label><input value={projectClientInput} onChange={e => setProjectClientInput(e.target.value)} placeholder="e.g. Internal or client name" className="field mb-4 w-full" maxLength={80}/><label className="mb-2 block text-xs text-slate-400">Project colour</label><div className="mb-6 flex flex-wrap gap-2">{['#8B7CFF','#31C48D','#F5A94A','#38BDF8','#F472B6','#A3E635'].map(color => <button key={color} type="button" onClick={() => setProjectColorInput(color)} aria-label={`Choose ${color}`} className={`h-8 w-8 rounded-full border-2 ${projectColorInput === color ? 'border-white scale-110' : 'border-transparent'}`} style={{backgroundColor:color}}/>)}</div><div className="flex justify-end gap-2"><button type="button" onClick={() => setShowProjectModal(false)} className="secondary-btn">Cancel</button><button type="submit" className="primary-btn">{editingProject ? 'Save changes' : 'Create project'}</button></div></form></div>}
      {showEntryModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"><form onSubmit={addManualEntry} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-base font-semibold text-white">{editingEntry ? 'Edit time entry' : 'Add time entry'}</h3><p className="mt-1 text-xs text-slate-500">{editingEntry ? 'Update the details of this time record.' : "Record time you've already spent."}</p></div><button type="button" onClick={() => { setShowEntryModal(false); setEditingEntry(null) }} className="rounded-lg p-2 text-slate-500 hover:bg-white/5"><X size={18}/></button></div><label className="mb-2 block text-xs text-slate-400">Task description <span className="text-slate-600">(optional)</span></label><input autoFocus value={manualTask} onChange={e => setManualTask(e.target.value)} placeholder="What did you work on?" className="field mb-4 w-full"/><label className="mb-2 block text-xs text-slate-400">Project <span className="text-slate-600">(optional)</span></label><input list="manual-project-options" value={manualProject} onChange={e => setManualProject(e.target.value)} placeholder="Choose or type a project name" className="field mb-1 w-full" maxLength={80}/><datalist id="manual-project-options">{projects.map(p => <option key={p.name} value={p.name}/>)}</datalist><p className="mb-4 text-[10px] text-slate-500">Both fields start blank. Enter either a task description or a project name; you do not need both.</p><div className="mb-4"><label className="mb-2 block text-xs text-slate-400">Date</label><input type="date" value={manualDate} onChange={e => setManualDate(e.target.value)} className="field w-full" max={localDateValue()}/></div><label className="mb-2 block text-xs text-slate-400">Working hours</label><div className="mb-3 grid grid-cols-2 gap-3"><div><label className="mb-1 block text-[10px] text-slate-500">Start time</label><input type="time" value={manualStart} onChange={e => setManualStart(e.target.value)} className="field w-full"/></div><div><label className="mb-1 block text-[10px] text-slate-500">End time</label><input type="time" value={manualEnd} onChange={e => setManualEnd(e.target.value)} className="field w-full"/></div></div><p className="mb-6 text-[10px] text-slate-500">Duration is calculated automatically from the start and end times.</p><div className="flex justify-end gap-2"><button type="button" onClick={() => { setShowEntryModal(false); setEditingEntry(null) }} className="secondary-btn">Cancel</button><button type="submit" className="primary-btn">{editingEntry ? 'Save changes' : 'Save entry'}</button></div></form></div>}
      <div className="fixed right-5 top-4 z-[70] flex items-center gap-2 rounded-xl border border-white/10 bg-[#111827]/90 px-3 py-2 shadow-xl backdrop-blur-xl"><span className="hidden text-[10px] text-slate-400 sm:inline">{currentUser?.name || currentUser?.email}</span><button onClick={onLogout} className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-300 hover:text-white"><LogOut size={13}/> Sign out</button></div>
      {toast && <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-[#13251f] px-4 py-3 text-xs font-medium text-emerald-200 shadow-2xl"><Check size={15}/>{toast}</div>}
    </div>
  )
}


function getEntryDateISO(entry) {
  if (entry.dateISO && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateISO)) return entry.dateISO
  const today = new Date()
  if (entry.date === 'Today') return localDateValue(today)
  if (entry.date === 'Yesterday') {
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    return localDateValue(yesterday)
  }
  const parsed = new Date(entry.date)
  return Number.isNaN(parsed.getTime()) ? '' : localDateValue(parsed)
}


function AttendancePage() {
  const [today, setToday] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [manualDate, setManualDate] = useState(() => localDateValue())
  const [manualCheckIn, setManualCheckIn] = useState('09:00')
  const [manualCheckOut, setManualCheckOut] = useState('18:00')
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState(() => localDateValue())

  async function loadAttendance() {
    try {
      const result = await api.getAttendance()
      setToday(result.today || null)
      setHistory(result.history || [])
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load attendance.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAttendance()
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const isCheckedIn = Boolean(today?.check_in && !today?.check_out)
  const totalSeconds = today
    ? Number(today.total_seconds || 0) + (isCheckedIn
      ? Math.max(0, Math.floor((now - new Date(today.check_in).getTime()) / 1000))
      : 0)
    : 0

  function formatAttendanceTime(value) {
    if (!value) return '—'
    return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
  }
  function formatAttendanceDate(value) {
    if (!value) return '—'
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
    return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  }
  function dateKey(value) {
    return String(value || '').slice(0, 10)
  }

  const attendanceByDate = useMemo(() => {
    const map = new Map()
    history.forEach(item => map.set(dateKey(item.attendance_date), item))
    return map
  }, [history])
  const attendedDates = [...attendanceByDate.keys()].filter(Boolean).sort()
  const currentStreak = useMemo(() => {
    const attended = new Set(attendedDates)
    let cursor = new Date()
    const todayKey = localDateValue(cursor)
    if (!attended.has(todayKey)) cursor.setDate(cursor.getDate() - 1)
    let count = 0
    while (attended.has(localDateValue(cursor))) {
      count += 1
      cursor.setDate(cursor.getDate() - 1)
    }
    return count
  }, [history, now])
  const longestStreak = useMemo(() => {
    let longest = 0
    let run = 0
    let previous = null
    attendedDates.forEach(key => {
      const current = new Date(`${key}T00:00:00`)
      if (previous) {
        const gap = Math.round((current - previous) / 86400000)
        run = gap === 1 ? run + 1 : 1
      } else run = 1
      longest = Math.max(longest, run)
      previous = current
    })
    return longest
  }, [history])

  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
  const monthDayOffset = (monthStart.getDay() + 6) % 7
  const monthDays = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate()
  const calendarCells = [...Array(monthDayOffset).fill(null), ...Array.from({ length: monthDays }, (_, i) => i + 1)]
  while (calendarCells.length % 7) calendarCells.push(null)
  const selectedRecord = attendanceByDate.get(selectedDate)

  async function handleAttendanceAction(action) {
    setProcessing(true); setError(''); setMessage('')
    try {
      const result = action === 'check-in' ? await api.checkIn() : await api.checkOut()
      setMessage(result.message || (action === 'check-in' ? 'Check-in successful.' : 'Check-out successful.'))
      await loadAttendance()
    } catch (err) { setError(err.message || 'Attendance action failed.') }
    finally { setProcessing(false) }
  }

  async function saveManualAttendance(event) {
    event.preventDefault()
    setProcessing(true); setError(''); setMessage('')
    try {
      const result = await api.saveManualAttendance({
        attendance_date: manualDate,
        check_in: manualCheckIn,
        check_out: manualCheckOut,
      })
      setMessage(result.message || 'Manual attendance saved successfully.')
      setSelectedDate(manualDate)
      setCalendarMonth(new Date(`${manualDate}T00:00:00`))
      await loadAttendance()
    } catch (err) { setError(err.message || 'Could not save manual attendance.') }
    finally { setProcessing(false) }
  }

  if (loading) return <div className="panel p-8 text-sm text-slate-400">Loading attendance records...</div>

  return (
    <div>
      <div className="mb-7">
        <div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> WORKSPACE MANAGEMENT</div>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Attendance Management</h1>
        <p className="mt-1.5 text-sm text-slate-500">Record attendance manually or use live check-in and check-out.</p>
      </div>
      {error && <div className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</div>}
      {message && <div className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</div>}

      <section className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="panel p-5"><div className="flex items-center justify-between"><span className="text-xs text-slate-500">Today's status</span><CalendarCheck size={19} className="text-violet-300" /></div><div className="mt-4 text-xl font-semibold text-white">{isCheckedIn ? 'Checked In' : today?.check_out ? 'Checked Out' : 'Not Checked In'}</div><p className="mt-2 text-xs text-slate-500">{today?.check_in ? `Check-in: ${formatAttendanceTime(today.check_in)}` : 'No check-in recorded today'}</p></div>
        <div className="panel p-5"><div className="flex items-center justify-between"><span className="text-xs text-slate-500">Working duration</span><Clock3 size={19} className="text-cyan-300" /></div><div className="mt-4 font-mono text-2xl font-semibold text-white">{formatDuration(totalSeconds)}</div><p className="mt-2 text-xs text-slate-500">{isCheckedIn ? 'Live working-hours counter' : "Today's recorded time"}</p></div>
        <div className="panel p-5"><div className="flex items-center justify-between"><span className="text-xs text-slate-500">Current attendance streak</span><Activity size={19} className="text-amber-300" /></div><div className="mt-4 text-xl font-semibold text-white">{currentStreak} {currentStreak === 1 ? 'day' : 'days'}</div><p className="mt-2 text-xs text-slate-500">Longest streak: {longestStreak} {longestStreak === 1 ? 'day' : 'days'}</p></div>
      </section>

      <section className="panel mb-5 p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-white">Live check-in / check-out</h2>
        <p className="mt-1 text-xs text-slate-500">Use this when recording attendance in real time.</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button onClick={() => handleAttendanceAction('check-in')} disabled={processing || Boolean(today?.check_in)} className="primary-btn flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-40"><LogIn size={16} /> Check In</button>
          <button onClick={() => handleAttendanceAction('check-out')} disabled={processing || !isCheckedIn} className="flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-40"><LogOut size={16} /> Check Out</button>
          <button onClick={loadAttendance} disabled={processing} className="secondary-btn flex items-center justify-center gap-2"><RefreshCw size={15} /> Refresh</button>
        </div>
      </section>

      <section className="panel mb-5 p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-white">Add attendance manually</h2>
        <p className="mt-1 text-xs text-slate-500">Choose a date and enter the actual check-in and check-out times. Saving an existing date will update that day's record.</p>
        <form onSubmit={saveManualAttendance} className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs text-slate-400">Attendance date<input type="date" max={localDateValue()} value={manualDate} onChange={e => setManualDate(e.target.value)} required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-sm text-white" /></label>
          <label className="text-xs text-slate-400">Check-in time<input type="time" value={manualCheckIn} onChange={e => setManualCheckIn(e.target.value)} required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-sm text-white" /></label>
          <label className="text-xs text-slate-400">Check-out time<input type="time" value={manualCheckOut} onChange={e => setManualCheckOut(e.target.value)} required className="mt-2 w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-sm text-white" /></label>
          <div className="flex items-end"><button type="submit" disabled={processing || !manualDate || manualCheckOut <= manualCheckIn} className="primary-btn w-full disabled:cursor-not-allowed disabled:opacity-40">{processing ? 'Saving...' : 'Save Attendance'}</button></div>
        </form>
      </section>

      <section className="panel mb-5 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-white">Attendance calendar</h2><p className="mt-1 text-xs text-slate-500">Green dates show recorded attendance. Select a date to view its details.</p></div><div className="flex items-center gap-2"><button aria-label="Previous month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} className="secondary-btn px-3">‹</button><span className="min-w-28 text-center text-xs font-medium text-slate-300">{calendarMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}</span><button aria-label="Next month" disabled={calendarMonth.getFullYear() === new Date().getFullYear() && calendarMonth.getMonth() >= new Date().getMonth()} onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} className="secondary-btn px-3 disabled:opacity-30">›</button></div></div>
        <div className="grid grid-cols-7 gap-1 text-center">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div key={day} className="py-2 text-[10px] font-semibold uppercase text-slate-500">{day}</div>)}
          {calendarCells.map((day, index) => {
            if (!day) return <div key={`blank-${index}`} className="h-11" />
            const key = localDateValue(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day))
            const record = attendanceByDate.get(key)
            const selected = key === selectedDate
            const isFuture = key > localDateValue()
            return <button key={key} disabled={isFuture} onClick={() => setSelectedDate(key)} className={`relative flex h-11 flex-col items-center justify-center rounded-xl text-xs transition ${selected ? 'ring-1 ring-violet-400 bg-violet-500/15 text-white' : record ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25' : 'text-slate-400 hover:bg-white/[.05]'} ${isFuture ? 'opacity-25' : ''}`}><span>{day}</span>{record && <span className="mt-0.5 h-1 w-1 rounded-full bg-emerald-400" />}</button>
          })}
        </div>
        <div className="mt-4 rounded-xl border border-white/[.06] bg-white/[.02] p-4"><div className="text-xs font-medium text-white">{formatAttendanceDate(selectedDate)}</div>{selectedRecord ? <div className="mt-2 grid gap-2 text-xs text-slate-400 sm:grid-cols-3"><span>Check-in: <strong className="text-slate-200">{formatAttendanceTime(selectedRecord.check_in)}</strong></span><span>Check-out: <strong className="text-slate-200">{formatAttendanceTime(selectedRecord.check_out)}</strong></span><span>Duration: <strong className="font-mono text-slate-200">{formatDuration(Number(selectedRecord.total_seconds || 0))}</strong></span></div> : <p className="mt-2 text-xs text-slate-500">No attendance record for this date.</p>}</div>
      </section>

      <section className="panel overflow-hidden"><div className="border-b border-white/[.06] px-5 py-4"><h2 className="text-sm font-semibold text-white">Attendance history</h2><p className="mt-1 text-xs text-slate-500">Attendance records for the last 365 days</p></div>
        {history.length === 0 ? <div className="px-5 py-12 text-center text-sm text-slate-500">No attendance records found.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3">Date</th><th className="px-5 py-3">Check-in</th><th className="px-5 py-3">Check-out</th><th className="px-5 py-3">Duration</th><th className="px-5 py-3">Status</th></tr></thead><tbody>{history.map(item => <tr key={item.id} className="border-t border-white/[.05] text-xs"><td className="px-5 py-4 text-slate-300">{formatAttendanceDate(item.attendance_date)}</td><td className="px-5 py-4 text-slate-400">{formatAttendanceTime(item.check_in)}</td><td className="px-5 py-4 text-slate-400">{formatAttendanceTime(item.check_out)}</td><td className="px-5 py-4 font-mono text-slate-300">{formatDuration(Number(item.total_seconds || 0))}</td><td className="px-5 py-4"><span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-300">{item.status === 'checked_out' ? 'Completed' : 'Checked In'}</span></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  )
}

function TimesheetPage({ entries, onAdd, onEdit, onDelete }) {
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDayISO, setSelectedDayISO] = useState(null)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const monday = new Date(today)
  const day = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - day + weekOffset * 7)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return { date, iso: localDateValue(date), label: date.toLocaleDateString([], { weekday: 'short' }), fullLabel: date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) }
  })
  const weekEnd = days[6].date
  const weekEntries = entries.filter(entry => {
    const iso = getEntryDateISO(entry)
    return iso && iso >= days[0].iso && iso <= days[6].iso
  })
  const totalSeconds = weekEntries.reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
  const selectedDayEntries = selectedDayISO
    ? weekEntries.filter(entry => getEntryDateISO(entry) === selectedDayISO)
    : weekEntries
  const selectedDay = days.find(item => item.iso === selectedDayISO)
  const formatWeekRange = `${monday.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${weekEnd.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`
  const isCurrentWeek = weekOffset === 0
  return (
    <div>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> TIME TRACKING</div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Timesheet</h1><p className="mt-1.5 text-sm text-slate-500">Review and manage your recorded hours by day and week.</p></div>
        <button onClick={onAdd} className="primary-btn flex items-center justify-center gap-2"><Plus size={15}/> Add time entry</button>
      </div>
      <section className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard title="Total this week" value={formatHours(totalSeconds)} change="Recorded" icon={Clock3} tone="violet" note="across seven days"/>
        <StatCard title="Time entries" value={String(weekEntries.length)} change="Saved" icon={ListChecks} tone="cyan" note="this week"/>
        <StatCard title="Daily average" value={formatHours(totalSeconds / 7)} change="Average" icon={CalendarDays} tone="green" note="per calendar day"/>
      </section>
      <div className="panel overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[.06] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div><h2 className="text-sm font-semibold text-slate-100">Weekly overview</h2><p className="mt-1 text-xs text-slate-500">{formatWeekRange}</p></div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setWeekOffset(value => value - 1); setSelectedDayISO(null) }} className="secondary-btn !px-3 !py-2" aria-label="Previous week"><ArrowDownRight size={14} className="rotate-45"/></button>
            <button onClick={() => { setWeekOffset(0); setSelectedDayISO(null) }} disabled={isCurrentWeek} className="secondary-btn !px-3 !py-2 disabled:cursor-not-allowed disabled:opacity-40">This week</button>
            <button onClick={() => { setWeekOffset(value => value + 1); setSelectedDayISO(null) }} disabled={isCurrentWeek} className="secondary-btn !px-3 !py-2 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next week"><ArrowUpRight size={14} className="rotate-45"/></button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-7 sm:p-5">
          {days.map(dayItem => {
            const dayEntries = weekEntries.filter(entry => getEntryDateISO(entry) === dayItem.iso)
            const seconds = dayEntries.reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
            const isToday = dayItem.iso === localDateValue(today)
            return <button type="button" key={dayItem.iso} onClick={() => setSelectedDayISO(current => current === dayItem.iso ? null : dayItem.iso)} aria-pressed={selectedDayISO === dayItem.iso} className={`w-full rounded-xl border p-3 text-left transition hover:border-violet-400/30 ${selectedDayISO === dayItem.iso ? 'border-violet-400/50 bg-violet-500/[.12]' : isToday ? 'border-violet-400/30 bg-violet-500/[.08]' : 'border-white/[.06] bg-white/[.02]'}`}>
              <div className="flex items-center justify-between"><span className="text-[11px] font-medium text-slate-400">{dayItem.label}</span>{isToday && <span className="text-[9px] font-semibold uppercase text-violet-300">Today</span>}</div>
              <div className="mt-1 text-xs text-slate-500">{dayItem.date.getDate()}</div>
              <div className="mt-3 font-mono text-lg font-semibold text-slate-100">{formatHours(seconds)}</div>
              <div className="mt-1 text-[10px] text-slate-600">{dayEntries.length} {dayEntries.length === 1 ? 'entry' : 'entries'}</div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-violet-400" style={{ width: `${Math.min(100, totalSeconds ? seconds / Math.max(...days.map(d => weekEntries.filter(e => getEntryDateISO(e) === d.iso).reduce((sum, e) => sum + Number(e.seconds || 0), 0)), 1) * 100 : 0)}%` }}/></div>
            </button>
          })}
        </div>
        <div className="border-t border-white/[.06] px-5 py-4 sm:px-6"><div className="mb-4 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-slate-100">{selectedDay ? `Time entries · ${selectedDay.fullLabel}` : 'Time entries'}</h3><p className="mt-1 text-xs text-slate-500">{selectedDay ? 'Entries recorded on the selected day' : 'Entries recorded during this week'}</p></div><div className="flex items-center gap-3"><span className="font-mono text-xs text-slate-400">{formatHours(selectedDay ? selectedDayEntries.reduce((sum, entry) => sum + Number(entry.seconds || 0), 0) : totalSeconds)} total</span>{selectedDay && <button onClick={() => setSelectedDayISO(null)} className="text-[10px] text-violet-300 hover:text-violet-200">Show week</button>}</div></div>
          {selectedDayEntries.length === 0 ? <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center"><CalendarDays size={24} className="mx-auto text-slate-600"/><p className="mt-2 text-xs text-slate-400">{selectedDay ? 'No time entries for this day' : 'No time entries for this week'}</p><p className="mt-1 text-[10px] text-slate-600">Add a manual entry or start the timer to record your work.</p></div> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left"><thead><tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-600"><th className="px-3 py-3">Date</th><th className="px-3 py-3">Description</th><th className="px-3 py-3">Project</th><th className="px-3 py-3">Time</th><th className="px-3 py-3 text-right">Duration</th><th className="px-3 py-3"/></tr></thead><tbody>{[...selectedDayEntries].sort((a,b) => `${getEntryDateISO(b)}${b.start || ''}`.localeCompare(`${getEntryDateISO(a)}${a.start || ''}`)).map(entry => <tr key={entry.id} className="border-t border-white/[.045] hover:bg-white/[.02]"><td className="px-3 py-3 text-xs text-slate-400">{new Date(`${getEntryDateISO(entry)}T00:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}</td><td className="px-3 py-3 text-xs font-medium text-slate-200">{entry.task || 'Work session'}</td><td className="px-3 py-3"><span className="inline-flex items-center gap-2 text-xs text-slate-400"><i className="h-2 w-2 rounded-full" style={{ background: entry.color || '#64748B' }}/>{entry.project || 'General'}</span></td><td className="px-3 py-3 text-xs text-slate-500">{entry.start || '—'} – {entry.end || '—'}</td><td className="px-3 py-3 text-right font-mono text-xs text-slate-300">{formatDuration(entry.seconds)}</td><td className="px-3 py-3"><div className="flex justify-end gap-1"><button onClick={() => onEdit(entry)} title="Edit entry" className="rounded-md p-1.5 text-slate-500 hover:bg-violet-500/10 hover:text-violet-300"><Pencil size={14}/></button><button onClick={() => onDelete(entry.id)} title="Delete entry" className="rounded-md p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>
          )}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600"><span>Timesheet totals are calculated from your saved time entries.</span><span>Data is stored in PostgreSQL.</span></div>
    </div>
  )
}


function ReportsPage({ entries, projects }) {
  const today = new Date()
  const defaultEnd = localDateValue(today)
  const defaultStartDate = new Date(today)
  defaultStartDate.setDate(defaultStartDate.getDate() - 29)
  const [startDate, setStartDate] = useState(localDateValue(defaultStartDate))
  const [endDate, setEndDate] = useState(defaultEnd)
  const [projectFilter, setProjectFilter] = useState('All')

  const filteredEntries = useMemo(() => entries.filter(entry => {
    const date = getEntryDateISO(entry)
    const inRange = date && date >= startDate && date <= endDate
    const inProject = projectFilter === 'All' || (entry.project || 'General') === projectFilter
    return inRange && inProject
  }), [entries, startDate, endDate, projectFilter])

  const totalSeconds = filteredEntries.reduce((sum, entry) => sum + Number(entry.seconds || 0), 0)
  const activeDays = new Set(filteredEntries.map(getEntryDateISO)).size
  const averageSeconds = activeDays ? totalSeconds / activeDays : 0
  const dailyMap = new Map()
  filteredEntries.forEach(entry => {
    const date = getEntryDateISO(entry)
    dailyMap.set(date, (dailyMap.get(date) || 0) + Number(entry.seconds || 0))
  })
  const dailyData = [...dailyMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, seconds]) => ({
    day: new Date(`${date}T00:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    hours: Number((seconds / 3600).toFixed(2)),
  }))
  const projectMap = new Map()
  filteredEntries.forEach(entry => {
    const name = entry.project || 'General'
    projectMap.set(name, (projectMap.get(name) || 0) + Number(entry.seconds || 0))
  })
  const projectData = [...projectMap.entries()].sort((a, b) => b[1] - a[1])
  const maxProjectSeconds = Math.max(1, ...projectData.map(item => item[1]))

  function exportCsv() {
    const rows = [
      ['Date', 'Task description', 'Project', 'Start time', 'End time', 'Duration (hours)'],
      ...filteredEntries.map(entry => [getEntryDateISO(entry), entry.task || 'Work session', entry.project || 'General', entry.start || '', entry.end || '', (Number(entry.seconds || 0) / 3600).toFixed(2)])
    ]
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `timeflow-report-${startDate}-to-${endDate}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  function setPreset(days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - (days - 1))
    setStartDate(localDateValue(start))
    setEndDate(localDateValue(end))
  }

  const invalidRange = startDate && endDate && startDate > endDate
  return (
    <div>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> WORKSPACE INSIGHTS</div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Reports & Analytics</h1><p className="mt-1.5 text-sm text-slate-500">Understand where your time goes using your saved time entries.</p></div>
        <button onClick={exportCsv} disabled={invalidRange || filteredEntries.length === 0} className="primary-btn flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-40"><Download size={15}/> Export CSV</button>
      </div>

      <section className="panel mb-5 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-100">Report filters</h2><div className="flex flex-wrap gap-2"><button onClick={() => setPreset(7)} className="secondary-btn !px-3 !py-1.5 text-[11px]">Last 7 days</button><button onClick={() => setPreset(30)} className="secondary-btn !px-3 !py-1.5 text-[11px]">Last 30 days</button><button onClick={() => setPreset(90)} className="secondary-btn !px-3 !py-1.5 text-[11px]">Last 90 days</button></div></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="mb-1.5 block text-[11px] text-slate-500">From date</label><input type="date" value={startDate} max={endDate || undefined} onChange={event => setStartDate(event.target.value)} className="field w-full"/></div>
          <div><label className="mb-1.5 block text-[11px] text-slate-500">To date</label><input type="date" value={endDate} min={startDate || undefined} onChange={event => setEndDate(event.target.value)} className="field w-full"/></div>
          <div><label className="mb-1.5 block text-[11px] text-slate-500">Project</label><select value={projectFilter} onChange={event => setProjectFilter(event.target.value)} className="field w-full"><option value="All">All projects</option>{projects.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}<option value="General">General</option></select></div>
        </div>
        {invalidRange && <p className="mt-2 text-xs text-rose-300">The start date must be before or equal to the end date.</p>}
      </section>

      <section className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total tracked time" value={formatHours(totalSeconds)} change="Selected range" icon={Clock3} tone="violet" note="based on saved entries"/>
        <StatCard title="Time entries" value={String(filteredEntries.length)} change="Records" icon={ListChecks} tone="cyan" note="in this date range"/>
        <StatCard title="Projects worked on" value={String(projectData.length)} change="Projects" icon={FolderKanban} tone="green" note="with recorded time"/>
        <StatCard title="Daily average" value={formatHours(averageSeconds)} change="Active days" icon={CalendarDays} tone="amber" note="average per day with activity"/>
      </section>

      <section className="mb-5 grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.85fr)]">
        <div className="panel p-5 sm:p-6">
          <div className="mb-5"><h2 className="text-sm font-semibold text-slate-100">Daily tracked hours</h2><p className="mt-1 text-xs text-slate-500">Hours recorded on each date in the selected range</p></div>
          {dailyData.length === 0 ? <div className="grid h-[260px] place-items-center text-xs text-slate-500">No activity found for this date range.</div> : <div className="h-[260px] w-full"><ResponsiveContainer width="100%" height="100%"><AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><defs><linearGradient id="reportHoursGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8B7CFF" stopOpacity={0.35}/><stop offset="95%" stopColor="#8B7CFF" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="rgba(148,163,184,.10)" vertical={false}/><XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: '#111827', border: '1px solid rgba(148,163,184,.18)', borderRadius: 10, color: '#e2e8f0' }} formatter={value => [`${value}h`, 'Tracked']}/><Area type="monotone" dataKey="hours" stroke="#a78bfa" strokeWidth={2} fill="url(#reportHoursGradient)"/></AreaChart></ResponsiveContainer></div>}
        </div>
        <div className="panel p-5 sm:p-6">
          <div className="mb-5"><h2 className="text-sm font-semibold text-slate-100">Time by project</h2><p className="mt-1 text-xs text-slate-500">Project totals for the selected range</p></div>
          {projectData.length === 0 ? <div className="py-12 text-center text-xs text-slate-500">No project activity found.</div> : <div className="space-y-5">{projectData.map(([name, seconds]) => <div key={name}><div className="mb-2 flex items-center justify-between gap-3"><span className="truncate text-xs text-slate-300">{name}</span><span className="shrink-0 font-mono text-xs text-slate-400">{formatHours(seconds)}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-violet-400" style={{ width: `${seconds / maxProjectSeconds * 100}%` }}/></div></div>)}</div>}
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[.06] px-5 py-4 sm:px-6"><div><h2 className="text-sm font-semibold text-slate-100">Detailed time records</h2><p className="mt-1 text-xs text-slate-500">{filteredEntries.length} entries included in this report</p></div><span className="font-mono text-xs text-slate-400">{formatHours(totalSeconds)} total</span></div>
        {filteredEntries.length === 0 ? <div className="px-5 py-12 text-center text-xs text-slate-500">No entries match these filters.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead><tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-600"><th className="px-5 py-3">Date</th><th className="px-5 py-3">Task</th><th className="px-5 py-3">Project</th><th className="px-5 py-3">Time</th><th className="px-5 py-3 text-right">Duration</th></tr></thead><tbody>{[...filteredEntries].sort((a, b) => `${getEntryDateISO(b)}${b.start || ''}`.localeCompare(`${getEntryDateISO(a)}${a.start || ''}`)).map(entry => <tr key={entry.id} className="border-t border-white/[.045] hover:bg-white/[.02]"><td className="px-5 py-3 text-xs text-slate-400">{new Date(`${getEntryDateISO(entry)}T00:00:00`).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })}</td><td className="px-5 py-3 text-xs text-slate-200">{entry.task || 'Work session'}</td><td className="px-5 py-3 text-xs text-slate-400">{entry.project || 'General'}</td><td className="px-5 py-3 text-xs text-slate-500">{entry.start || '—'} – {entry.end || '—'}</td><td className="px-5 py-3 text-right font-mono text-xs text-slate-300">{formatDuration(entry.seconds)}</td></tr>)}</tbody></table></div>}
      </section>
      <div className="mt-4 text-[10px] text-slate-600">Reports use your saved database time entries. Export creates a CSV file that can be opened in Excel.</div>
    </div>
  )
}

function ProjectsPage({ projects, entries, onAdd, onEdit, onDelete }) {
  const totalTracked = entries.reduce((sum, entry) => sum + entry.seconds, 0)
  return (
    <div>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> WORKSPACE MANAGEMENT</div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Projects</h1><p className="mt-1.5 text-sm text-slate-500">Create and organize projects, then track the time spent on each one.</p></div>
        <button onClick={onAdd} className="primary-btn flex items-center justify-center gap-2"><FolderPlus size={16}/> New project</button>
      </div>
      <section className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard title="Total projects" value={String(projects.length)} change="Active" icon={FolderKanban} tone="violet" note="in this workspace"/>
        <StatCard title="Time recorded" value={formatHours(totalTracked)} change="Tracked" icon={Clock3} tone="cyan" note="across all projects"/>
        <StatCard title="Time entries" value={String(entries.length)} change="Saved" icon={ListChecks} tone="green" note="across all projects"/>
      </section>
      {projects.length === 0 ? <div className="panel px-6 py-16 text-center"><div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-violet-400/10 text-violet-300"><FolderKanban size={22}/></div><h2 className="text-sm font-semibold text-white">No projects yet</h2><p className="mt-2 text-xs text-slate-500">Create a project to start organizing your tracked time.</p><button onClick={onAdd} className="primary-btn mt-5"><Plus size={14}/> Create your first project</button></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map(project => {
            const projectEntries = entries.filter(entry => entry.project === project.name)
            const seconds = projectEntries.reduce((sum, entry) => sum + entry.seconds, 0)
            return <div key={project.name} className="panel p-5 transition hover:border-white/[.12]">
              <div className="mb-4 flex items-start justify-between"><div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{backgroundColor:`${project.color}22`,color:project.color}}><FolderKanban size={18}/></span><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-slate-100">{project.name}</h2><p className="mt-1 truncate text-[11px] text-slate-500">{project.client || 'No client'}</p></div></div><div className="flex shrink-0 gap-1"><button onClick={() => onEdit(project)} title="Edit project" className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-slate-200"><Pencil size={14}/></button><button onClick={() => onDelete(project)} title="Delete project" className="rounded-lg p-2 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={14}/></button></div></div>
              <div className="grid grid-cols-2 gap-3 border-t border-white/[.06] pt-4"><div><div className="text-[10px] uppercase tracking-wider text-slate-600">Tracked time</div><div className="mt-1 font-mono text-lg font-semibold text-white">{formatHours(seconds)}</div></div><div><div className="text-[10px] uppercase tracking-wider text-slate-600">Entries</div><div className="mt-1 text-lg font-semibold text-white">{projectEntries.length}</div></div></div>
            </div>
          })}
        </div>
      )}
    </div>
  )
}

function StatCard({ title, value, change, icon: Icon, tone, note }) {
  const tones = {
    violet: 'bg-violet-400/10 text-violet-300 ring-violet-400/10',
    cyan: 'bg-cyan-400/10 text-cyan-300 ring-cyan-400/10',
    green: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/10',
    amber: 'bg-amber-400/10 text-amber-300 ring-amber-400/10',
  }
  return <div className="panel p-5 transition duration-200 hover:-translate-y-0.5 hover:border-white/[.12]"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">{title}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ring-1 ${tones[tone]}`}><Icon size={17}/></span></div><div className="mt-4 flex items-end justify-between gap-2"><div className="text-[25px] font-semibold tracking-tight text-white">{value}</div><span className="mb-1 flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400"><ArrowUpRight size={12}/>{change}</span></div><div className="mt-1 text-[10px] text-slate-600">{note}</div></div>
}



function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [providerMessage, setProviderMessage] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (mode === 'register' && password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'register') {
        await api.register({ name, email, password })
        setNotice('Account created. Sign in with your new credentials.')
        setMode('login')
        setPassword('')
        setConfirmPassword('')
      } else {
        const result = await api.login({ email, password })
        sessionStorage.setItem('timeflow_token', result.token)
        onAuthenticated(result.user)
      }
    } catch (requestError) {
      setError(requestError.message || 'Authentication failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function showProviderSetup(provider) {
    setProviderMessage(`${provider} sign-in is part of the next OAuth setup step. The provider application credentials and redirect URL must be configured before this option can authenticate users.`)
  }

  return (
    <main className="auth-scene relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 text-slate-100">
      <div className="auth-grid" aria-hidden="true" />
      <div className="auth-orb auth-orb-one" aria-hidden="true" />
      <div className="auth-orb auth-orb-two" aria-hidden="true" />
      <div className="auth-orb auth-orb-three" aria-hidden="true" />
      <div className="auth-ring auth-ring-one" aria-hidden="true" />
      <div className="auth-ring auth-ring-two" aria-hidden="true" />

      <div className="auth-layout relative z-10 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_440px]">
        <section className="auth-intro hidden lg:block">
          <div className="mb-8 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-xs text-slate-300 backdrop-blur-xl">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-violet-400/15 text-violet-200"><Clock3 size={16}/></span>
            TIMEFLOW <span className="text-slate-600">/</span> WORKSPACE PLATFORM
          </div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[.32em] text-violet-300">Make every hour count</p>
          <h1 className="max-w-xl font-['Space_Grotesk'] text-5xl font-semibold leading-[1.08] tracking-tight text-white xl:text-6xl">Your workday,<br/><span className="auth-gradient-text">in perfect flow.</span></h1>
          <p className="mt-6 max-w-md text-sm leading-7 text-slate-400">A focused workspace for time tracking, attendance, projects and professional team productivity.</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[['01','Track time'],['02','Manage work'],['03','See progress']].map(([number,label]) => <div key={number} className="rounded-2xl border border-white/[.08] bg-white/[.035] p-4 backdrop-blur-xl"><div className="font-mono text-[10px] text-violet-300">{number}</div><div className="mt-2 text-xs font-medium text-slate-200">{label}</div></div>)}
          </div>
        </section>

        <section className="auth-card relative w-full rounded-[28px] border border-white/[.12] p-6 shadow-2xl backdrop-blur-2xl sm:p-8">
          <div className="auth-card-glow" aria-hidden="true" />
          <div className="relative">
            <div className="mb-7 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-2xl border border-violet-300/20 bg-gradient-to-br from-violet-400 to-indigo-600 text-white shadow-lg shadow-violet-950/50"><Clock3 size={22}/></div>
                <div><div className="font-['Space_Grotesk'] text-lg font-bold tracking-tight text-white">TimeFlow</div><div className="text-[10px] uppercase tracking-[.2em] text-slate-500">Professional workspace</div></div>
              </div>
              <div className="rounded-full border border-emerald-400/15 bg-emerald-400/[.07] px-3 py-1.5 text-[10px] font-medium text-emerald-300"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400"/>SECURE ACCESS</div>
            </div>

            <div className="mb-6">
              <h2 className="font-['Space_Grotesk'] text-2xl font-semibold text-white">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
              <p className="mt-2 text-xs leading-5 text-slate-400">{mode === 'login' ? 'Sign in to continue to your TimeFlow workspace.' : 'Set up your professional TimeFlow account.'}</p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => showProviderSetup('Google')} className="auth-provider-btn"><span className="auth-google-mark">G</span>Google</button>
              <button type="button" onClick={() => showProviderSetup('Microsoft')} className="auth-provider-btn"><span className="auth-ms-mark"><i/><i/><i/><i/></span>Microsoft</button>
            </div>
            {providerMessage && <div className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/[.07] p-3 text-[11px] leading-5 text-amber-100">{providerMessage}</div>}

            <div className="auth-divider mb-5"><span>OR CONTINUE WITH EMAIL</span></div>

            <form onSubmit={submit} className="space-y-4">
              {mode === 'register' && <div><label className="mb-2 block text-[11px] font-medium text-slate-300">Full name</label><div className="auth-input-wrap"><Building2 size={15}/><input value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" autoComplete="name" maxLength={150} required/></div></div>}
              <div><label className="mb-2 block text-[11px] font-medium text-slate-300">Work email</label><div className="auth-input-wrap"><Mail size={15}/><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" autoComplete="email" maxLength={254} required/></div></div>
              <div><label className="mb-2 block text-[11px] font-medium text-slate-300">Password</label><div className="auth-input-wrap"><LockKeyhole size={15}/><input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required/><button type="button" className="auth-eye" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={15}/> : <Eye size={15}/>}</button></div></div>
              {mode === 'register' && <div><label className="mb-2 block text-[11px] font-medium text-slate-300">Confirm password</label><div className="auth-input-wrap"><LockKeyhole size={15}/><input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter your password" autoComplete="new-password" minLength={8} required/></div></div>}
              {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[.07] px-3 py-2.5 text-[11px] text-rose-200">{error}</div>}
              {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.07] px-3 py-2.5 text-[11px] text-emerald-200">{notice}</div>}
              <button type="submit" disabled={busy} className="auth-submit-btn w-full">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in to TimeFlow' : 'Create account'} <ArrowRight size={16}/></button>
            </form>

            <div className="mt-6 text-center text-xs text-slate-400">{mode === 'login' ? "Don't have a TimeFlow account?" : 'Already have an account?'} <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); setProviderMessage('') }} className="font-semibold text-violet-300 transition hover:text-violet-200">{mode === 'login' ? 'Create account' : 'Sign in'}</button></div>
            <div className="mt-7 flex items-center justify-center gap-2 border-t border-white/[.07] pt-5 text-[10px] text-slate-500"><ShieldCheck size={13} className="text-emerald-400"/> Professional access · Your workspace stays focused</div>
          </div>
        </section>
      </div>
      <div className="absolute bottom-4 left-0 right-0 z-10 text-center text-[10px] text-slate-600">© 2027 TimeFlow · Built for professional productivity</div>
    </main>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    let active = true
    const token = sessionStorage.getItem('timeflow_token')
    if (!token) {
      setCheckingSession(false)
      return () => { active = false }
    }
    api.getCurrentUser()
      .then(result => { if (active) setUser(result.user) })
      .catch(() => { if (active) sessionStorage.removeItem('timeflow_token') })
      .finally(() => { if (active) setCheckingSession(false) })
    return () => { active = false }
  }, [])

  function logout() {
    sessionStorage.removeItem('timeflow_token')
    setUser(null)
  }

  if (checkingSession) {
    return <div className="auth-loading"><div className="auth-loading-mark"><Clock3 size={22}/></div><span>Preparing your workspace…</span></div>
  }
  if (!user) return <AuthScreen onAuthenticated={setUser}/>
  return <TimeFlowDashboard currentUser={user} onLogout={logout}/>
}

export default App
