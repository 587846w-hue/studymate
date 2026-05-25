import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import './index.css'

const moodOptions = [
  { mood: 'Happy', icon: '☀️', desc: 'Feeling bright and positive' },
  { mood: 'Calm', icon: '☁️', desc: 'Peaceful and relaxed' },
  { mood: 'Stressed', icon: '🌧️', desc: 'A little overwhelmed' },
  { mood: 'Tired', icon: '🌙', desc: 'Low energy today' },
  { mood: 'Motivated', icon: '🌱', desc: 'Ready to make progress' },
  { mood: 'Inspired', icon: '✨', desc: 'Creative and full of ideas' },
]

const scenes = ['Rain', 'Library', 'Night', 'Silent']

const defaultFolders = [
  { name: 'General', color: 'blue' },
  { name: 'Course', color: 'green' },
  { name: 'Revision', color: 'orange' },
  { name: 'Exam', color: 'red' },
  { name: 'Personal', color: 'purple' },
]

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return { text: 'Good morning', icon: '☀️' }
  if (hour < 18) return { text: 'Good afternoon', icon: '🌤️' }
  return { text: 'Good evening', icon: '🌙' }
}

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m}m`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-GB', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function sameDay(a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

function getCalendarDays(offset = 0) {
  const today = new Date()
  const start = new Date(today)
  start.setDate(today.getDate() + offset * 28)

  return Array.from({ length: 28 }).map((_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return date
  })
}

function getWeekday(date) {
  return date.toLocaleDateString('en-GB', { weekday: 'short' })
}

function Icon({ name }) {
  const icons = {
    dashboard: '⌂',
    notes: '✎',
    focus: '◎',
    planner: '☑',
    mood: '🌣',
    logout: '↪',
    menu: '☰',
  }

  return <span className="nav-icon">{icons[name]}</span>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)

  const [authMode, setAuthMode] = useState('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [authMessage, setAuthMessage] = useState('')

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activePage, setActivePage] = useState('dashboard')

  const [notes, setNotes] = useState([])
  const [folders, setFolders] = useState([])
  const [selectedFolder, setSelectedFolder] = useState('General')
  const [newFolderName, setNewFolderName] = useState('')
  const [searchNote, setSearchNote] = useState('')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteContent, setNoteContent] = useState('')

  const [plans, setPlans] = useState([])
  const [planType, setPlanType] = useState('today')
  const [planContent, setPlanContent] = useState('')

  const [moodEntries, setMoodEntries] = useState([])
  const [mood, setMood] = useState('')
  const [moodText, setMoodText] = useState('')

  const [focusSessions, setFocusSessions] = useState([])
  const [seconds, setSeconds] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [scene, setScene] = useState('Rain')

  const [calendarOffset, setCalendarOffset] = useState(0)

  const greeting = getGreeting()
  const calendarDays = getCalendarDays(calendarOffset)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return
    fetchProfile()
    fetchFolders()
    fetchNotes()
    fetchPlans()
    fetchMoods()
    fetchFocusSessions()
  }, [session])

  useEffect(() => {
    if (!timerRunning) return
    const interval = setInterval(() => setSeconds((prev) => prev + 1), 1000)
    return () => clearInterval(interval)
  }, [timerRunning])

  const totalFocusSeconds = useMemo(
    () => focusSessions.reduce((sum, item) => sum + (item.duration_seconds || 0), 0),
    [focusSessions]
  )

  const remainingTodayPlans = useMemo(
    () => plans.filter((plan) => plan.type === 'today' && !plan.completed).length,
    [plans]
  )

  const latestMood = moodEntries[0]?.mood || 'No mood yet'
  const latestNote = notes[0]?.title || 'No notes yet'
  const latestFocus = focusSessions[0]
    ? `${formatTime(focusSessions[0].duration_seconds)} · ${focusSessions[0].scene}`
    : 'No session yet'

  const filteredNotes = notes.filter((note) => {
    const matchesFolder = note.tag === selectedFolder
    const matchesSearch =
      note.title?.toLowerCase().includes(searchNote.toLowerCase()) ||
      note.content?.toLowerCase().includes(searchNote.toLowerCase())

    return matchesFolder && matchesSearch
  })

  async function register() {
    setAuthMessage('')

    if (!username || !email || !password) {
      setAuthMessage('Please enter username, email and password.')
      return
    }

    const { data, error } = await supabase.auth.signUp({ email, password })

    if (error) {
      setAuthMessage(error.message)
      return
    }

    if (data.user) {
      await supabase.from('profiles').insert({
        id: data.user.id,
        username,
      })

      for (const folder of defaultFolders) {
        await supabase.from('folders').insert({
          user_id: data.user.id,
          name: folder.name,
          color: folder.color,
        })
      }
    }

    setAuthMessage('Registration successful. Please login.')
    setAuthMode('login')
  }

  async function login() {
    setAuthMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setAuthMessage(error.message)
  }

  async function logout() {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }

  async function fetchProfile() {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single()

    setProfile(data)
  }

  async function fetchFolders() {
    const { data } = await supabase
      .from('folders')
      .select('*')
      .order('created_at', { ascending: true })

    if (!data || data.length === 0) {
      setFolders(defaultFolders)
      return
    }

    setFolders(data)
  }

  async function addFolder() {
    const clean = newFolderName.trim()
    if (!clean) return

    await supabase.from('folders').insert({
      user_id: session.user.id,
      name: clean,
      color: 'blue',
    })

    setNewFolderName('')
    fetchFolders()
  }

  async function fetchNotes() {
    const { data } = await supabase
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false })

    setNotes(data || [])
  }

  async function addNote() {
    if (!noteTitle.trim() && !noteContent.trim()) return

    await supabase.from('notes').insert({
      user_id: session.user.id,
      title: noteTitle || 'Untitled Note',
      content: noteContent,
      tag: selectedFolder,
    })

    setNoteTitle('')
    setNoteContent('')
    fetchNotes()
  }

  async function deleteNote(id) {
    await supabase.from('notes').delete().eq('id', id)
    fetchNotes()
  }

  async function fetchPlans() {
    const { data } = await supabase
      .from('plans')
      .select('*')
      .order('created_at', { ascending: false })

    setPlans(data || [])
  }

  async function addPlan() {
    if (!planContent.trim()) return

    await supabase.from('plans').insert({
      user_id: session.user.id,
      type: planType,
      content: planContent,
      completed: false,
    })

    setPlanContent('')
    fetchPlans()
  }

  async function togglePlan(id, completed) {
    await supabase.from('plans').update({ completed: !completed }).eq('id', id)
    fetchPlans()
  }

  async function deletePlan(id) {
    await supabase.from('plans').delete().eq('id', id)
    fetchPlans()
  }

  async function fetchMoods() {
    const { data } = await supabase
      .from('moods')
      .select('*')
      .order('created_at', { ascending: false })

    setMoodEntries(data || [])
  }

  async function addMood() {
    if (!mood) {
      alert('Please choose your mood first.')
      return
    }

    if (!moodText.trim()) {
      alert('Please write something in your journal.')
      return
    }

    const { error } = await supabase.from('moods').insert({
      user_id: session.user.id,
      mood,
      content: moodText,
    })

    if (error) {
      alert(error.message)
      return
    }

    setMood('')
    setMoodText('')
    fetchMoods()
  }

  async function fetchFocusSessions() {
    const { data } = await supabase
      .from('focus_sessions')
      .select('*')
      .order('created_at', { ascending: false })

    setFocusSessions(data || [])
  }

  async function saveFocusSession() {
    if (seconds === 0) return

    await supabase.from('focus_sessions').insert({
      user_id: session.user.id,
      scene,
      duration_seconds: seconds,
    })

    fetchFocusSessions()
  }

  async function resetTimer() {
    if (seconds > 0) await saveFocusSession()
    setTimerRunning(false)
    setSeconds(0)
  }

  const focusClass =
    scene === 'Rain'
      ? 'rain-scene'
      : scene === 'Library'
      ? 'library-scene'
      : scene === 'Night'
      ? 'night-scene'
      : 'silent-scene'

  if (!session) {
    return (
      <div className="auth-layout">
        <section className="auth-left">
          <div className="brand-badge">StudyMate</div>
          <h1>Your cozy study companion.</h1>
          <p>Plan your study, save notes, track focus time, and record your mood.</p>

          <div className="auth-points">
            <span>Notes</span>
            <span>Focus</span>
            <span>Planner</span>
            <span>Mood Journal</span>
          </div>
        </section>

        <section className="auth-card">
          <h2>{authMode === 'login' ? 'Welcome back' : 'Create your space'}</h2>
          <p className="muted">
            {authMode === 'login'
              ? 'Login to continue your study journey.'
              : 'Start from zero and build your own learning system.'}
          </p>

          {authMode === 'register' && (
            <input
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}

          <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />

          <input
            type={showPassword ? 'text' : 'password'}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button className="text-button" onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? 'Hide password' : 'Show password'}
          </button>

          {authMode === 'login' ? (
            <button className="primary-btn" onClick={login}>Login</button>
          ) : (
            <button className="primary-btn" onClick={register}>Register</button>
          )}

          {authMessage && <p className="auth-message">{authMessage}</p>}

          <button
            className="switch-btn"
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
          >
            {authMode === 'login'
              ? 'Need an account? Register'
              : 'Already have an account? Login'}
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className={`app-layout ${sidebarOpen ? 'sidebar-expanded' : ''}`}>
      <aside className="sidebar">
        <button className="menu-button" onClick={() => setSidebarOpen(!sidebarOpen)}>
          <Icon name="menu" />
        </button>

        <div className="brand-mark">☾</div>

        <nav>
          <button className={activePage === 'dashboard' ? 'active' : ''} onClick={() => setActivePage('dashboard')}>
            <Icon name="dashboard" /><b>Home</b>
          </button>
          <button className={activePage === 'notes' ? 'active' : ''} onClick={() => setActivePage('notes')}>
            <Icon name="notes" /><b>Notes</b>
          </button>
          <button className={activePage === 'focus' ? 'active' : ''} onClick={() => setActivePage('focus')}>
            <Icon name="focus" /><b>Focus</b>
          </button>
          <button className={activePage === 'planner' ? 'active' : ''} onClick={() => setActivePage('planner')}>
            <Icon name="planner" /><b>Planner</b>
          </button>
          <button className={activePage === 'mood' ? 'active' : ''} onClick={() => setActivePage('mood')}>
            <Icon name="mood" /><b>Mood</b>
          </button>
        </nav>

        <button className="logout-btn" onClick={logout}>
          <Icon name="logout" /><b>Logout</b>
        </button>
      </aside>

      <main className="main-content">
        {activePage === 'dashboard' && (
          <section>
            <div className="top-bar">
              <div>
                <h1>{greeting.text}, {profile?.username || 'friend'}</h1>
                <p className="subtitle">Ready to build your own study rhythm?</p>
              </div>
              <div className="time-pill">
                {greeting.icon} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>

            <div className="dashboard-grid">
              <button className="big-card blue-card" onClick={() => setActivePage('notes')}>
                <div>
                  <p className="label">NOTES</p>
                  <h2>{notes.length} Notes</h2>
                  <p>Your ideas and knowledge, all in one place.</p>
                  <span className="card-link">View Notes →</span>
                </div>
                <footer>Last note <b>{latestNote}</b></footer>
              </button>

              <button className="big-card green-card" onClick={() => setActivePage('focus')}>
                <div>
                  <p className="label">FOCUS</p>
                  <h2>{formatTime(totalFocusSeconds)}</h2>
                  <p>Total focus time. Stay focused, stay calm.</p>
                  <span className="card-link">Start Focus →</span>
                </div>
                <footer>Last session <b>{latestFocus}</b></footer>
              </button>

              <button className="big-card orange-card has-calendar" onClick={() => setActivePage('planner')}>
                <div>
                  <p className="label">PLANNER</p>
                  <h2>{remainingTodayPlans} Tasks</h2>
                  <p>Plan your day and achieve your goals.</p>
                  <span className="card-link">View Planner →</span>
                </div>

                <div className="mini-calendar">
                  {calendarDays.slice(0, 21).map((day) => {
                    const plan = plans.find((item) => sameDay(item.created_at, day))
                    return (
                      <span className={plan?.completed ? 'done-day' : plan ? 'plan-day' : ''} key={day.toISOString()}>
                        {day.getDate()}
                      </span>
                    )
                  })}
                </div>

                <footer>Today <b>{remainingTodayPlans} remaining</b></footer>
              </button>

              <button className="big-card purple-card has-calendar" onClick={() => setActivePage('mood')}>
                <div>
                  <p className="label">MOOD</p>
                  <h2>{latestMood}</h2>
                  <p>Record how you feel and reflect gently.</p>
                  <span className="card-link">View Journal →</span>
                </div>

                <div className="mini-calendar mood-mini-calendar">
                  {calendarDays.slice(0, 21).map((day) => {
                    const entry = moodEntries.find((item) => sameDay(item.created_at, day))
                    const option = moodOptions.find((item) => item.mood === entry?.mood)

                    return (
                      <span className={entry ? 'mood-day' : ''} key={day.toISOString()}>
                        {option?.icon || day.getDate()}
                      </span>
                    )
                  })}
                </div>

                <footer>This week <b>{moodEntries.length} entries</b></footer>
              </button>
            </div>
          </section>
        )}

        {activePage === 'notes' && (
          <section>
            <div className="notes-header">
              <div>
                <h1>Notes</h1>
                <p className="subtitle">Organize your study notes in one place.</p>
              </div>
              <input
                className="search-input"
                placeholder="Search notes..."
                value={searchNote}
                onChange={(e) => setSearchNote(e.target.value)}
              />
            </div>

            <div className="notes-layout">
              <aside className="folder-panel">
                <h2>My Folders</h2>

                {folders.map((folder) => (
                  <button
                    key={folder.id || folder.name}
                    className={`folder-item ${selectedFolder === folder.name ? 'active' : ''}`}
                    onClick={() => setSelectedFolder(folder.name)}
                  >
                    <span className={`folder-dot ${folder.color || 'blue'}`} />
                    <b>{folder.name}</b>
                    <em>{notes.filter((note) => note.tag === folder.name).length}</em>
                  </button>
                ))}

                <div className="new-folder">
                  <input
                    placeholder="New folder"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                  />
                  <button onClick={addFolder}>+</button>
                </div>
              </aside>

              <div className="paper-board">
                <div className="note-editor">
                  <input
                    placeholder="Note title"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                  />

                  <textarea
                    placeholder="Write your note..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                  />

                  <button className="primary-btn" onClick={addNote}>Save note</button>
                </div>

                <div className="paper-list">
                  {filteredNotes.length === 0 ? (
                    <div className="empty-state paper-empty">
                      <h3>No notes in this folder</h3>
                      <p>Start writing your first note.</p>
                    </div>
                  ) : (
                    filteredNotes.map((note) => (
                      <article className="paper-note" key={note.id}>
                        <div>
                          <span>{note.tag}</span>
                          <h3>{note.title}</h3>
                          <p>{note.content}</p>
                        </div>
                        <div className="paper-meta">
                          <b>{formatDate(note.created_at)}</b>
                          <button onClick={() => deleteNote(note.id)}>Delete</button>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {activePage === 'focus' && (
          <section className="focus-page">
            <h1>Focus Timer</h1>
            <p className="subtitle">Choose a scene and begin a calm study session.</p>

            <div className={`focus-hero ${focusClass}`}>
              <div className="scene-animation" />

              <div className="focus-top">
                <span>Focus Mode</span>
                <select value={scene} onChange={(e) => setScene(e.target.value)}>
                  {scenes.map((item) => <option key={item}>{item}</option>)}
                </select>
              </div>

              <h2>{formatTime(seconds)}</h2>
              <p>Stay focused, stay calm.</p>

              <div className="scene-row">
                {scenes.map((item) => (
                  <button
                    key={item}
                    className={scene === item ? 'selected' : ''}
                    onClick={() => setScene(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="timer-actions">
                <button className="primary-btn" onClick={() => setTimerRunning(true)}>Start</button>
                <button onClick={() => setTimerRunning(false)}>Pause</button>
                <button onClick={resetTimer}>Save & Reset</button>
              </div>
            </div>

            <div className="list">
              {focusSessions.length === 0 ? (
                <div className="empty-state">
                  <h3>No focus sessions yet</h3>
                  <p>Your saved focus time will appear here.</p>
                </div>
              ) : (
                focusSessions.map((item) => (
                  <article className="item-card" key={item.id}>
                    <h3>{item.scene}</h3>
                    <p>{formatTime(item.duration_seconds)}</p>
                  </article>
                ))
              )}
            </div>
          </section>
        )}

        {activePage === 'planner' && (
          <section>
            <h1>Planner</h1>
            <p className="subtitle">Plan today, this week, and your future goals.</p>

            <div className="planner-calendar">
              <div className="calendar-header">
                <h2>Study Calendar</h2>

                <div>
                  <button onClick={() => setCalendarOffset((value) => Math.max(value - 1, -13))}>←</button>
                  <button onClick={() => setCalendarOffset(0)}>Today</button>
                  <button onClick={() => setCalendarOffset((value) => Math.min(value + 1, 13))}>→</button>
                </div>
              </div>

              <div className="calendar-grid">
                {calendarDays.map((day) => {
                  const plan = plans.find((item) => sameDay(item.created_at, day))

                  return (
                    <div
                      className={`calendar-cell ${sameDay(day, new Date()) ? 'today-cell' : ''} ${plan?.completed ? 'completed-day' : plan ? 'planned-day' : ''}`}
                      key={day.toISOString()}
                    >
                      <small>{getWeekday(day)}</small>
                      <b>{day.getDate()}</b>
                      <span>{plan ? (plan.completed ? '✓' : '•') : ''}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="panel">
              <select value={planType} onChange={(e) => setPlanType(e.target.value)}>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="future">Future Goal</option>
              </select>

              <input placeholder="Add a study goal..." value={planContent} onChange={(e) => setPlanContent(e.target.value)} />
              <button className="primary-btn" onClick={addPlan}>Add plan</button>
            </div>

            <div className="list">
              {plans.length === 0 ? (
                <div className="empty-state">
                  <h3>Nothing planned yet</h3>
                  <p>Start with one small goal.</p>
                </div>
              ) : (
                plans.map((plan) => (
                  <article className="item-card row" key={plan.id}>
                    <div>
                      <span>{plan.type}</span>
                      <h3 className={plan.completed ? 'done-text' : ''}>{plan.content}</h3>
                    </div>
                    <div className="row-actions">
                      <button onClick={() => togglePlan(plan.id, plan.completed)}>
                        {plan.completed ? 'Undo' : 'Done'}
                      </button>
                      <button onClick={() => deletePlan(plan.id)}>Delete</button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        )}

        {activePage === 'mood' && (
          <section>
            <h1>Mood Journal</h1>
            <p className="subtitle">Write down how studying feels today.</p>

            <div className="mood-calendar">
              <div className="calendar-header">
                <h2>Mood Calendar</h2>

                <div>
                  <button onClick={() => setCalendarOffset((value) => Math.max(value - 1, -13))}>←</button>
                  <button onClick={() => setCalendarOffset(0)}>Today</button>
                  <button onClick={() => setCalendarOffset((value) => Math.min(value + 1, 13))}>→</button>
                </div>
              </div>

              <div className="calendar-grid">
                {calendarDays.map((day) => {
                  const entry = moodEntries.find((item) => sameDay(item.created_at, day))
                  const option = moodOptions.find((item) => item.mood === entry?.mood)

                  return (
                    <div
                      className={`calendar-cell ${sameDay(day, new Date()) ? 'today-cell' : ''}`}
                      key={day.toISOString()}
                    >
                      <small>{getWeekday(day)}</small>
                      <b>{day.getDate()}</b>
                      <span>{option?.icon || ''}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="mood-picker">
              {moodOptions.map((item) => (
                <button
                  key={item.mood}
                  className={`mood-card ${mood === item.mood ? 'active' : ''}`}
                  onClick={() => setMood(item.mood)}
                >
                  <span>{item.icon}</span>
                  <b>{item.mood}</b>
                  <p>{item.desc}</p>
                </button>
              ))}
            </div>

            <div className="panel">
              <textarea
                placeholder="Write your thoughts..."
                value={moodText}
                onChange={(e) => setMoodText(e.target.value)}
              />

              <button className="primary-btn" onClick={addMood}>Save journal</button>
            </div>

            <div className="list">
              {moodEntries.length === 0 ? (
                <div className="empty-state">
                  <h3>No journal entries yet</h3>
                  <p>Write your first reflection.</p>
                </div>
              ) : (
                moodEntries.map((item) => {
                  const option = moodOptions.find((moodItem) => moodItem.mood === item.mood)

                  return (
                    <article className="item-card" key={item.id}>
                      <span>{option?.icon} {item.mood}</span>
                      <h3>{formatDate(item.created_at)}</h3>
                      <p>{item.content}</p>
                    </article>
                  )
                })
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}