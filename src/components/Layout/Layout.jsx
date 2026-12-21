import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Sidebar from '../Sidebar/Sidebar'
import Header from '../Header/Header'
import { useApi } from '../../contexts/ApiContext'
import { API_ENDPOINTS } from '../../constants/constants'
import { Provider } from 'react-redux'
import { createSessionStore } from '../../store'
import { fetchMasterData, fetchQuestionBanks, fetchInstitutions } from '../../store/masterDataSlice'
import { workspaceKey, readStoredAccessToken } from '../../utils/authToken'

function Layout() {
  const { accessToken, apiBaseUrl } = useApi()
  return <Workspace key={JSON.stringify([apiBaseUrl, workspaceKey(accessToken)])} />
}

function Workspace() {
  const { apiBaseUrl, refreshToken, clearTokens, ensureAccessToken } = useApi()
  const [session, setSession] = useState(null)
  const user = session?.user
  const [authError, setAuthError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed')
    return saved === 'true'
  })
  const [isSidebarOpen, setIsSidebarOpen] = useState(false) // For small screens
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 600)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    setIsSidebarOpen(false)
  }, [pathname])

  useEffect(() => {
    const updateViewport = () => {
      const mobile = window.innerWidth <= 600
      setIsMobile(mobile)
      if (!mobile) setIsSidebarOpen(false)
    }
    window.addEventListener('resize', updateViewport)
    return () => window.removeEventListener('resize', updateViewport)
  }, [])

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', JSON.stringify(isSidebarCollapsed))
    document.documentElement.setAttribute('data-sidebar-collapsed', isSidebarCollapsed)
  }, [isSidebarCollapsed])

  const toggleSidebar = () => {
    // On small screens, toggle open state instead of collapsed state
    if (window.innerWidth <= 600) {
      setIsSidebarOpen(!isSidebarOpen)
    } else {
      setIsSidebarCollapsed(!isSidebarCollapsed)
    }
  }
  
  useEffect(() => {
    if (!apiBaseUrl) return
    const controller = new AbortController()
    const { signal } = controller
    const checkAuth = async () => {
      setLoading(true)
      setAuthError(false)
      for (const force of [false, true]) {
        const token = await ensureAccessToken({ force })
        if (signal.aborted) return
        if (!token) break
        const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.CHECK}?t=${Date.now()}`, {
          signal,
          headers: { Authorization: `Bearer ${token}` }
        })
        if (response.status === 401) continue
        if (!response.ok) throw new Error('Session check failed')
        const data = await response.json()
        if (signal.aborted) return
        if (workspaceKey(token) !== workspaceKey(readStoredAccessToken())) {
          throw new Error('Session changed')
        }
        if (!data.authenticated || !data.user) continue

        localStorage.setItem('user', JSON.stringify(data.user))
        const store = createSessionStore()
        const params = { apiBaseUrl, accessToken: token }
        store.dispatch(fetchMasterData(params))
        store.dispatch(fetchQuestionBanks(params))
        if (['primary_admin', 'campuszen_admin', 'college_admin'].includes(data.user.role)) {
          store.dispatch(fetchInstitutions(params))
        }
        setSession({ user: data.user, store })
        setLoading(false)
        return
      }
      if (signal.aborted) return
      clearTokens()
      localStorage.removeItem('user')
      setLoading(false)
    }
    checkAuth().catch(() => {
      if (signal.aborted) return
      setAuthError(true)
      setLoading(false)
    })
    return () => controller.abort()
  }, [apiBaseUrl, ensureAccessToken, clearTokens, retry])

  const logout = async () => {
    try {
      // Call logout endpoint if refresh token exists
      const rt = refreshToken || localStorage.getItem('refreshToken')
      if (apiBaseUrl) {
        await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.LOGOUT}`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ refreshToken: rt })
        })
      }
    } catch (error) {
      console.error('Logout failed:', error)
    } finally {
      // Clear tokens and user data regardless of API call result
      clearTokens()
      localStorage.removeItem('user')
      setSession(null)
      navigate('/login', { replace: true })
    }
  }

  if (authError) {
    return <div role="alert">Unable to verify your session. <button onClick={() => setRetry(value => value + 1)}>Try again</button></div>
  }

  if (!loading && !session) return <Navigate to="/login" replace />

  if (loading) {
    return (
      <div className="cz-loading">
        <div className="spinner"></div>
      </div>
    )
  }

  if (pathname.startsWith('/admin/') && !['primary_admin', 'campuszen_admin', 'college_admin', 'admin'].includes(user?.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div className="cz-shell">
      <a href="#workspace-content" className="cz-skip-link">Skip to content</a>
      <Sidebar 
        user={user} 
        isCollapsed={isSidebarCollapsed} 
        isOpen={isSidebarOpen}
        isMobile={isMobile}
        onClose={() => setIsSidebarOpen(false)}
      />
      <Header 
        user={user} 
        logout={logout} 
        onToggleSidebar={toggleSidebar}
        isSidebarCollapsed={isSidebarCollapsed}
        isSidebarOpen={isSidebarOpen}
        isMobile={isMobile}
      />
      <main className="cz-workspace" id="workspace-content">
        <Suspense fallback={<div className="cz-loading" role="status" aria-label="Loading page"><div className="spinner" /></div>}>
          <Provider store={session.store}>
            <Outlet context={{ user, logout }} />
          </Provider>
        </Suspense>
      </main>
    </div>
  )
}

export default Layout
