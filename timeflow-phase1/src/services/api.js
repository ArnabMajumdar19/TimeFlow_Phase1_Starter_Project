const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status})`)
  }

  return data
}

export const api = {
  getProjects: () => request('/projects'),
  createProject: (name) => request('/projects', {
    method: 'POST',
    body: JSON.stringify({ name }),
  }),
  updateProject: (id, name) => request(`/projects/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  getTimeEntries: () => request('/time-entries'),
  createTimeEntry: (entry) => request('/time-entries', {
    method: 'POST',
    body: JSON.stringify(entry),
  }),
  updateTimeEntry: (id, entry) => request(`/time-entries/${id}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  }),
  deleteTimeEntry: (id) => request(`/time-entries/${id}`, { method: 'DELETE' }),

  // Persistent timer operations
  getActiveTimer: () => request('/time-entries/timer/active'),
  startTimer: (timer) => request('/time-entries/timer/start', {
    method: 'POST',
    body: JSON.stringify(timer),
  }),
  pauseTimer: (id) => request(`/time-entries/timer/${id}/pause`, { method: 'POST' }),
  resumeTimer: (id) => request(`/time-entries/timer/${id}/resume`, { method: 'POST' }),
  stopTimer: (id) => request(`/time-entries/timer/${id}/stop`, { method: 'POST' }),

  // Attendance operations
  getAttendance: () => request('/attendance'),
  checkIn: () => request('/attendance/check-in', { method: 'POST' }),
  checkOut: () => request('/attendance/check-out', { method: 'POST' }),
  saveManualAttendance: (record) => request('/attendance/manual', {
    method: 'POST',
    body: JSON.stringify(record),
  }),
}
