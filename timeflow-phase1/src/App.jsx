import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bell, CalendarDays,
  Check, ChevronDown, CircleHelp, Clock3, Command, CreditCard, Download,
  Ellipsis, FolderKanban, LayoutDashboard, ListChecks, Menu, MoreHorizontal,
  Pencil, Play, Plus, Search, Settings, ShieldCheck, Square, Timer, Trash2, FolderPlus,
  TrendingUp, Users, X, Zap
} from 'lucide-react'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'

const starterEntries = [
  { id: 1, task: 'Design system exploration', project: 'Website redesign', color: '#8B7CFF', date: 'Today', start: '09:10', end: '10:40', seconds: 5400, billable: true },
  { id: 2, task: 'API endpoint planning', project: 'Mobile app', color: '#31C48D', date: 'Today', start: '10:55', end: '12:10', seconds: 4500, billable: true },
  { id: 3, task: 'Team stand-up & notes', project: 'Internal', color: '#F5A94A', date: 'Today', start: '13:00', end: '13:30', seconds: 1800, billable: false },
  { id: 4, task: 'Research competitor flows', project: 'Website redesign', color: '#8B7CFF', date: 'Yesterday', start: '15:00', end: '16:25', seconds: 5100, billable: true },
]

const starterProjects = [
  { name: 'Website redesign', color: '#8B7CFF', client: 'Acme Studio' },
  { name: 'Mobile app', color: '#31C48D', client: 'Northstar Labs' },
  { name: 'Internal', color: '#F5A94A', client: 'TimeFlow' },
]

const chartData = [
  { day: 'Mon', hours: 5.4 }, { day: 'Tue', hours: 7.2 }, { day: 'Wed', hours: 6.1 },
  { day: 'Thu', hours: 8.0 }, { day: 'Fri', hours: 5.8 }, { day: 'Sat', hours: 2.4 },
  { day: 'Sun', hours: 0.8 },
]

const navItems = [
  { label: 'Workspace', items: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Time tracker', icon: Timer }, { label: 'Timesheet', icon: CalendarDays }, { label: 'Projects', icon: FolderKanban }, { label: 'Reports', icon: BarChart3 }] },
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
function readSaved(key, fallback) {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

function App() {
  const [activeNav, setActiveNav] = useState('Overview')
  const [entries, setEntries] = useState(() => readSaved('timeflow.entries', starterEntries))
  const [projects, setProjects] = useState(() => readSaved('timeflow.projects', starterProjects))
  const [timer, setTimer] = useState(() => readSaved('timeflow.timer', null))
  const [now, setNow] = useState(Date.now())
  const [task, setTask] = useState('')
  const [project, setProject] = useState('')
  const [filter, setFilter] = useState('All')
  const [showEntryModal, setShowEntryModal] = useState(false)
  const [showProjectMenu, setShowProjectMenu] = useState(false)
  const [showProjectModal, setShowProjectModal] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [projectNameInput, setProjectNameInput] = useState('')
  const [projectClientInput, setProjectClientInput] = useState('')
  const [projectColorInput, setProjectColorInput] = useState('#8B7CFF')
  const [manualTask, setManualTask] = useState('')
  const [manualProject, setManualProject] = useState(projects[0].name)
  const [manualHours, setManualHours] = useState('1')
  const [manualMinutes, setManualMinutes] = useState('0')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => localStorage.setItem('timeflow.entries', JSON.stringify(entries)), [entries])
  useEffect(() => localStorage.setItem('timeflow.projects', JSON.stringify(projects)), [projects])
  useEffect(() => localStorage.setItem('timeflow.timer', JSON.stringify(timer)), [timer])

  const elapsed = timer ? Math.max(0, Math.floor((now - timer.startedAt) / 1000)) : 0
  const todaySeconds = entries.filter(e => e.date === 'Today').reduce((sum, e) => sum + e.seconds, 0) + elapsed
  const weekSeconds = 35 * 3600 + 42 * 60 + 18 + (timer ? elapsed : 0)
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

  function startTimer() {
    if (!task.trim()) {
      notify('Add a task description before starting.')
      return
    }
    if (timer) {
      notify('A timer is already running. Stop it before starting another.')
      return
    }
    const projectName = project.trim()
    if (!projectName) {
      notify('Enter a project name before starting.')
      return
    }
    let selected = projects.find(p => p.name.toLowerCase() === projectName.toLowerCase())
    if (!selected) {
      const projectColors = ['#8B7CFF', '#31C48D', '#F5A94A', '#38BDF8', '#F472B6', '#A3E635']
      selected = {
        name: projectName,
        color: projectColors[projects.length % projectColors.length],
        client: 'Custom project'
      }
      setProjects(current => [...current, selected])
    }
    setProject(selected.name)
    setShowProjectMenu(false)
    setTimer({ task: task.trim(), project: selected.name, color: selected.color, startedAt: Date.now(), billable: selected.name !== 'Internal' })
    setTask('')
    notify('Timer started.')
  }

  function stopTimer() {
    if (!timer) return
    const end = Date.now()
    const seconds = Math.max(1, Math.floor((end - timer.startedAt) / 1000))
    const startDate = new Date(timer.startedAt)
    const endDate = new Date(end)
    const time = d => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
    setEntries(current => [{
      id: Date.now(), task: timer.task, project: timer.project, color: timer.color,
      date: 'Today', start: time(startDate), end: time(endDate), seconds, billable: timer.billable
    }, ...current])
    setTimer(null)
    notify(`Saved ${formatDuration(seconds)} to your time entries.`)
  }

  function addManualEntry(e) {
    e.preventDefault()
    const hours = Number(manualHours)
    const minutes = Number(manualMinutes)
    if (!manualTask.trim() || !Number.isFinite(hours) || !Number.isFinite(minutes) || hours < 0 || minutes < 0 || minutes > 59 || hours + minutes / 60 <= 0) {
      notify('Enter a task and a valid duration.')
      return
    }
    const selected = projects.find(p => p.name === manualProject) || projects[0]
    const seconds = Math.round(hours * 3600 + minutes * 60)
    setEntries(current => [{
      id: Date.now(), task: manualTask.trim(), project: selected.name, color: selected.color,
      date: 'Today', start: 'Manual', end: '—', seconds, billable: selected.name !== 'Internal'
    }, ...current])
    setManualTask('')
    setManualHours('1')
    setManualMinutes('0')
    setShowEntryModal(false)
    notify('Manual time entry added.')
  }

  function deleteEntry(id) {
    setEntries(current => current.filter(entry => entry.id !== id))
    notify('Time entry deleted.')
  }

  function openProjectModal(projectToEdit = null) {
    setEditingProject(projectToEdit)
    setProjectNameInput(projectToEdit?.name || '')
    setProjectClientInput(projectToEdit?.client || '')
    setProjectColorInput(projectToEdit?.color || '#8B7CFF')
    setShowProjectModal(true)
  }

  function saveProject(e) {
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

    if (editingProject) {
      const oldName = editingProject.name
      const updated = { ...editingProject, name, client: projectClientInput.trim() || 'No client', color: projectColorInput }
      setProjects(current => current.map(p => p.name === oldName ? updated : p))
      setEntries(current => current.map(entry => entry.project === oldName ? { ...entry, project: name, color: projectColorInput } : entry))
      if (timer?.project === oldName) setTimer(current => current ? { ...current, project: name, color: projectColorInput } : current)
      if (project === oldName) setProject(name)
      if (manualProject === oldName) setManualProject(name)
      if (filter === oldName) setFilter(name)
      notify('Project updated.')
    } else {
      setProjects(current => [...current, { name, client: projectClientInput.trim() || 'No client', color: projectColorInput }])
      setProject(name)
      setManualProject(name)
      notify('Project created.')
    }
    setShowProjectModal(false)
    setEditingProject(null)
  }

  function deleteProject(projectToDelete) {
    if (timer?.project === projectToDelete.name) {
      notify('Stop the timer for this project before deleting it.')
      return
    }
    if (!window.confirm(`Delete "${projectToDelete.name}"? Existing time entries will be kept.`)) return
    setProjects(current => current.filter(p => p.name !== projectToDelete.name))
    if (project === projectToDelete.name) setProject(projects.find(p => p.name !== projectToDelete.name)?.name || '')
    if (manualProject === projectToDelete.name) setManualProject(projects.find(p => p.name !== projectToDelete.name)?.name || '')
    if (filter === projectToDelete.name) setFilter('All')
    setShowProjectMenu(true)
    notify('Project deleted. Existing time entries were kept.')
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
          {activeNav === 'Projects' ? (
            <ProjectsPage projects={projects} entries={entries} onAdd={() => openProjectModal()} onEdit={openProjectModal} onDelete={deleteProject} />
          ) : <>
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div><div className="mb-2 flex items-center gap-2 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> YOUR WORKSPACE</div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Good morning, Jordan <span className="inline-block origin-bottom-right animate-[wave_1.8s_ease-in-out_infinite]">✦</span></h1><p className="mt-1.5 text-sm text-slate-500">Here's what's happening with your time today.</p></div>
            <div className="flex items-center gap-2 text-xs text-slate-400"><CalendarDays size={15}/>{todayLabel()}</div>
          </div>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Tracked today" value={formatDuration(todaySeconds)} change="+12.8%" icon={Clock3} tone="violet" note="vs. yesterday"/>
            <StatCard title="This week" value={formatHours(weekSeconds)} change="+8.2%" icon={CalendarDays} tone="cyan" note="vs. last week"/>
            <StatCard title="Active projects" value={String(projects.length)} change="Projects" icon={FolderKanban} tone="green" note="in this workspace"/>
            <StatCard title="Focus score" value="86%" change="+5.4%" icon={Activity} tone="amber" note="great momentum"/>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(310px,.85fr)]">
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[.06] px-5 py-4 sm:px-6"><div><h2 className="text-sm font-semibold text-slate-100">Time tracker</h2><p className="mt-1 text-xs text-slate-500">Capture what you're working on</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${timer ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-700/40 text-slate-500'}`}><span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${timer ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`}/>{timer ? 'TRACKING' : 'NOT TRACKING'}</span></div>
              <div className="p-5 sm:p-6">
                <div className="grid gap-3 md:grid-cols-[1fr_190px]">
                  <div className="relative"><label className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-slate-500">What are you working on?</label><input value={task} onChange={e => setTask(e.target.value)} onKeyDown={e => e.key === 'Enter' && startTimer()} disabled={!!timer} placeholder={timer ? timer.task : 'e.g. Designing the new landing page'} className="field w-full" /></div>
                  <div className="relative">
                    <label htmlFor="timer-project" className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-slate-500">Project</label>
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
                  {!timer ? <button onClick={startTimer} className="primary-btn flex w-full items-center justify-center gap-2 sm:w-auto"><Play size={16} fill="currentColor"/> Start timer</button> : <button onClick={stopTimer} className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:bg-rose-400 sm:w-auto"><Square size={14} fill="currentColor"/> Stop timer</button>}
                </div>
                <div className="mt-4 flex items-center justify-between"><div className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} className="text-emerald-400"/> Your time is saved in this browser</div><button onClick={() => setShowEntryModal(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"><Plus size={14}/> Add time manually</button></div>
              </div>
            </div>

            <div className="panel p-5 sm:p-6">
              <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-slate-100">Weekly activity</h2><p className="mt-1 text-xs text-slate-500">Your tracked hours this week</p></div><button className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5"><Ellipsis size={18}/></button></div>
              <div className="mt-5 flex items-end gap-2"><span className="text-3xl font-semibold tracking-tight text-white">35.7</span><span className="pb-1 text-xs text-slate-500">hours</span><span className="mb-1 ml-auto flex items-center gap-1 text-[11px] font-medium text-emerald-400"><ArrowUpRight size={13}/> 8.2%</span></div>
              <div className="mt-2 h-[164px] w-full">
                <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 2, left: -25, bottom: 0 }}><defs><linearGradient id="hoursFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8B7CFF" stopOpacity={0.35}/><stop offset="100%" stopColor="#8B7CFF" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#ffffff" strokeOpacity={0.06} vertical={false}/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10 }} dy={9}/><YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 10 }} tickFormatter={v => `${v}h`}/><Tooltip contentStyle={{ background: '#151c2e', border: '1px solid #29334a', borderRadius: 10, color: '#e2e8f0', fontSize: 12 }} formatter={v => [`${v} hours`, 'Tracked']}/><Area type="monotone" dataKey="hours" stroke="#9B8CFF" strokeWidth={2.5} fill="url(#hoursFill)" activeDot={{ r: 5, fill: '#B5A8FF', stroke: '#151c2e', strokeWidth: 3 }}/></AreaChart></ResponsiveContainer>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/[.06] pt-4 text-xs"><span className="text-slate-500">Daily average</span><span className="font-semibold text-slate-200">5h 06m</span></div>
            </div>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
            <div className="panel">
              <div className="flex flex-col justify-between gap-3 border-b border-white/[.06] px-5 py-4 sm:flex-row sm:items-center sm:px-6"><div><h2 className="text-sm font-semibold text-slate-100">Recent time entries</h2><p className="mt-1 text-xs text-slate-500">A look at where your time went</p></div><div className="flex items-center gap-2"><select value={filter} onChange={e => setFilter(e.target.value)} className="field !w-auto !py-2 text-xs"><option>All</option>{projects.map(p => <option key={p.name}>{p.name}</option>)}</select><button onClick={() => setShowEntryModal(true)} className="secondary-btn whitespace-nowrap"><Plus size={14}/> Add entry</button></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[570px] text-left"><thead><tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-600"><th className="px-6 py-3">Description</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Time</th><th className="px-4 py-3 text-right">Duration</th><th className="px-5 py-3"></th></tr></thead><tbody>{visibleEntries.slice(0,5).map(entry => <tr key={entry.id} className="border-t border-white/[.045] transition hover:bg-white/[.02]"><td className="px-6 py-3.5"><div className="text-xs font-medium text-slate-200">{entry.task}</div><div className="mt-1 text-[10px] text-slate-600">{entry.date}</div></td><td className="px-4 py-3.5"><span className="inline-flex items-center gap-2 text-xs text-slate-400"><i className="h-2 w-2 rounded-full" style={{ background: entry.color }}/>{entry.project}</span></td><td className="px-4 py-3.5 text-xs text-slate-500">{entry.start} – {entry.end}</td><td className="px-4 py-3.5 text-right font-mono text-xs text-slate-300">{formatDuration(entry.seconds)}</td><td className="px-5 py-3.5 text-right"><button onClick={() => deleteEntry(entry.id)} title="Delete entry" className="rounded-md p-1.5 text-slate-600 hover:bg-rose-500/10 hover:text-rose-300"><X size={14}/></button></td></tr>)}</tbody></table>{visibleEntries.length === 0 && <div className="px-6 py-10 text-center text-xs text-slate-500">No entries found for this project.</div>}</div>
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
      {showEntryModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"><form onSubmit={addManualEntry} className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-base font-semibold text-white">Add time entry</h3><p className="mt-1 text-xs text-slate-500">Record time you've already spent.</p></div><button type="button" onClick={() => setShowEntryModal(false)} className="rounded-lg p-2 text-slate-500 hover:bg-white/5"><X size={18}/></button></div><label className="mb-2 block text-xs text-slate-400">Task description</label><input autoFocus value={manualTask} onChange={e => setManualTask(e.target.value)} placeholder="What did you work on?" className="field mb-4 w-full"/><label className="mb-2 block text-xs text-slate-400">Project</label><select value={manualProject} onChange={e => setManualProject(e.target.value)} className="field mb-4 w-full">{projects.map(p => <option key={p.name}>{p.name}</option>)}</select><label className="mb-2 block text-xs text-slate-400">Duration</label><div className="mb-6 grid grid-cols-2 gap-3"><div><input type="number" min="0" max="24" value={manualHours} onChange={e => setManualHours(e.target.value)} className="field w-full"/><span className="mt-1 block text-[10px] text-slate-600">Hours</span></div><div><input type="number" min="0" max="59" value={manualMinutes} onChange={e => setManualMinutes(e.target.value)} className="field w-full"/><span className="mt-1 block text-[10px] text-slate-600">Minutes</span></div></div><div className="flex justify-end gap-2"><button type="button" onClick={() => setShowEntryModal(false)} className="secondary-btn">Cancel</button><button type="submit" className="primary-btn">Save entry</button></div></form></div>}
      {toast && <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-[#13251f] px-4 py-3 text-xs font-medium text-emerald-200 shadow-2xl"><Check size={15}/>{toast}</div>}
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

export default App
