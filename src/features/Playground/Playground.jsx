import './playgroundWorkspace.css';
import ResizeHandle from '../../design/ResizeHandle';
import ThemeSwitch from '../../design/ThemeSwitch';
import { ActionButton, PageContent, Toolbar } from "../../design/Primitives";
import { createViewStyles } from "../../design/viewStyles";
const styles = createViewStyles("Playground");
import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Editor from '../../design/CodeSurface';
import { useApi } from '../../contexts/ApiContext';
import { API_ENDPOINTS } from "../../constants/constants.js";
import { useConfirmModal } from '../../hooks/useConfirmModal';
const DEFAULT_HTML = `<div class="card">
  <h1>Hello Playground</h1>
  <p>Edit HTML, CSS &amp; JS — the preview updates as you type.</p>
  <button id="btn">Click me</button>
</div>`;
const DEFAULT_CSS = `body {
  font-family: system-ui, sans-serif;
  display: grid;
  place-items: center;
  min-height: 100vh;
  margin: 0;
  background: #f2f5fb;
}

.card {
  background: #ffffff;
  color: #0f172a;
  padding: 32px;
  border-radius: 12px;
  border: 1px solid #dde3f0;
  text-align: center;
}

button {
  margin-top: 12px;
  padding: 8px 18px;
  border: none;
  border-radius: 8px;
  background: #2457e6;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}`;
const DEFAULT_JS = `const btn = document.getElementById('btn');
let count = 0;
btn.addEventListener('click', () => {
  count += 1;
  console.log('Button clicked', count, 'time(s)');
  btn.textContent = 'Clicked ' + count + ' time' + (count === 1 ? '' : 's');
});

console.log('Playground ready!');`;
const TABS = [{
  key: 'html',
  label: 'HTML',
  language: 'html'
}, {
  key: 'css',
  label: 'CSS',
  language: 'css'
}, {
  key: 'js',
  label: 'JS',
  language: 'javascript'
}];
function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric'
  }) + ', ' + d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit'
  });
}
function Playground() {
  const {
    shareId
  } = useParams();
  const navigate = useNavigate();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const {
    confirm,
    ConfirmDialog
  } = useConfirmModal();
  const shareMode = Boolean(shareId);
  const [html, setHtml] = useState(DEFAULT_HTML);
  const [css, setCss] = useState(DEFAULT_CSS);
  const [js, setJs] = useState(DEFAULT_JS);
  const [activeTab, setActiveTab] = useState('html');
  const [srcDoc, setSrcDoc] = useState('');
  const [title, setTitle] = useState('Untitled');
  const [projectId, setProjectId] = useState(null);
  const [currentShareId, setCurrentShareId] = useState(null);
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [leftWidth, setLeftWidth] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [previewWidthPx, setPreviewWidthPx] = useState(0);
  const workspaceRef = useRef(null);
  const previewRef = useRef(null);
  const [logs, setLogs] = useState([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const apiFetch = useCallback(async (endpoint, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch(`${apiBaseUrl}${endpoint}`, {
      ...options,
      headers
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || err.error || `Request failed (${res.status})`);
    }
    return res.status === 204 ? null : res.json();
  }, [apiBaseUrl, accessToken]);
  const loadProjects = useCallback(async (searchTerm = '') => {
    if (!apiBaseUrl || !accessToken) return;
    try {
      const params = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
      const data = await apiFetch(`${API_ENDPOINTS.PLAYGROUND.LIST}${params}`);
      setProjects(data.projects || []);
    } catch (err) {
      console.error('Failed to load playground projects:', err);
    }
  }, [apiBaseUrl, accessToken, apiFetch]);
  useEffect(() => {
    if (shareMode) return;
    const t = setTimeout(() => loadProjects(search), 250);
    return () => clearTimeout(t);
  }, [search, shareMode, loadProjects]);
  useEffect(() => {
    if (!shareMode || !apiBaseUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch(API_ENDPOINTS.PLAYGROUND.PUBLIC(shareId));
        if (cancelled) return;
        const p = data.project;
        setHtml(p.html || '');
        setCss(p.css || '');
        setJs(p.js || '');
        setTitle(p.title || 'Untitled');
        setProjectId(null);
        setCurrentShareId(null);
      } catch (err) {
        toast.error('Shared playground not found');
        navigate('/playground', {
          replace: true
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shareMode, shareId, apiBaseUrl, apiFetch, navigate]);
  useEffect(() => {
    const timeout = setTimeout(() => {
      setLogs([]);
      setSrcDoc(`<!DOCTYPE html>
<html>
  <head>
    <style>${css}</style>
    <script>
      (function () {
        var send = function (level, args) {
          try {
            var msg = Array.prototype.map.call(args, function (a) {
              try { return typeof a === 'object' ? JSON.stringify(a) : String(a); }
              catch (e) { return String(a); }
            }).join(' ');
            parent.postMessage({ source: 'playground-console', level: level, message: msg }, '*');
          } catch (e) {}
        };
        ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
          var orig = console[level];
          console[level] = function () { send(level, arguments); if (orig) orig.apply(console, arguments); };
        });
        window.addEventListener('error', function (e) { send('error', [e.message]); });
        window.addEventListener('unhandledrejection', function (e) { send('error', ['Unhandled promise rejection: ' + e.reason]); });
      })();
    <\/script>
  </head>
  <body>
    ${html}
    <script>
      try {
${js}
      } catch (err) {
        console.error(err && err.message ? err.message : err);
      }
    <\/script>
  </body>
</html>`);
    }, 350);
    return () => clearTimeout(timeout);
  }, [html, css, js]);
  useEffect(() => {
    const onMessage = event => {
      const data = event.data;
      if (data && data.source === 'playground-console') {
        setLogs(prev => [...prev, {
          level: data.level,
          message: data.message,
          id: Date.now() + Math.random()
        }]);
        setConsoleOpen(open => open || data.level === 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  const updatePreviewWidth = useCallback(() => {
    if (previewRef.current) {
      setPreviewWidthPx(Math.round(previewRef.current.getBoundingClientRect().width));
    }
  }, []);
  useEffect(() => {
    updatePreviewWidth();
  }, [leftWidth, sidebarOpen, updatePreviewWidth]);
  useEffect(() => {
    window.addEventListener('resize', updatePreviewWidth);
    return () => window.removeEventListener('resize', updatePreviewWidth);
  }, [updatePreviewWidth]);
  const valueForTab = useCallback(() => {
    if (activeTab === 'html') return html;
    if (activeTab === 'css') return css;
    return js;
  }, [activeTab, html, css, js]);
  const handleChange = useCallback(value => {
    const next = value ?? '';
    if (activeTab === 'html') setHtml(next);else if (activeTab === 'css') setCss(next);else setJs(next);
  }, [activeTab]);
  const activeLanguage = TABS.find(t => t.key === activeTab)?.language;
  const resetToNew = useCallback(() => {
    setHtml(DEFAULT_HTML);
    setCss(DEFAULT_CSS);
    setJs(DEFAULT_JS);
    setTitle('Untitled');
    setProjectId(null);
    setCurrentShareId(null);
    setLogs([]);
  }, []);
  const handleNew = useCallback(() => {
    if (shareMode) navigate('/playground');
    resetToNew();
  }, [shareMode, navigate, resetToNew]);
  const openProject = useCallback(async id => {
    try {
      const data = await apiFetch(API_ENDPOINTS.PLAYGROUND.GET(id));
      const p = data.project;
      setHtml(p.html || '');
      setCss(p.css || '');
      setJs(p.js || '');
      setTitle(p.title || 'Untitled');
      setProjectId(p.id);
      setCurrentShareId(p.share_id);
      setLogs([]);
      if (shareMode) navigate('/playground');
    } catch (err) {
      toast.error(err.message || 'Failed to open project');
    }
  }, [apiFetch, shareMode, navigate]);
  const handleSave = useCallback(async () => {
    if (!accessToken) {
      toast.error('Please log in to save playgrounds');
      return null;
    }
    setSaving(true);
    try {
      const payload = {
        title: title || 'Untitled',
        html,
        css,
        js
      };
      if (projectId && !shareMode) {
        await apiFetch(API_ENDPOINTS.PLAYGROUND.UPDATE(projectId), {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        toast.success('Saved');
        loadProjects(search);
        return currentShareId;
      }
      const data = await apiFetch(API_ENDPOINTS.PLAYGROUND.CREATE, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setProjectId(data.id);
      setCurrentShareId(data.share_id);
      if (shareMode) navigate('/playground');
      toast.success('Saved as a new copy');
      loadProjects(search);
      return data.share_id;
    } catch (err) {
      toast.error(err.message || 'Failed to save');
      return null;
    } finally {
      setSaving(false);
    }
  }, [accessToken, title, html, css, js, projectId, currentShareId, shareMode, apiFetch, loadProjects, search, navigate]);
  const handleShare = useCallback(async () => {
    let share = !shareMode && projectId ? currentShareId : null;
    if (!share) {
      share = await handleSave();
      if (!share) return;
    }
    const url = `${window.location.origin}/playground/share/${share}`;
    navigator.clipboard?.writeText(url).then(() => toast.success('Share link copied to clipboard'), () => toast.info(url));
  }, [currentShareId, projectId, shareMode, handleSave]);
  const handleDelete = useCallback(async (id, e) => {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Delete playground',
      message: 'Delete this playground? This action cannot be undone.',
      confirmText: 'Delete'
    });
    if (!ok) return;
    try {
      await apiFetch(API_ENDPOINTS.PLAYGROUND.DELETE(id), {
        method: 'DELETE'
      });
      if (id === projectId) resetToNew();
      loadProjects(search);
      toast.success('Deleted');
    } catch (err) {
      toast.error(err.message || 'Failed to delete');
    }
  }, [apiFetch, projectId, resetToNew, loadProjects, search, confirm]);
  return <PageContent className={styles.playground} view="Playground">
      {}
      {!shareMode && <div className={`${styles.sidebar} ${sidebarOpen ? '' : styles.sidebarCollapsed}`}>
          {sidebarOpen ? <>
              <div className={styles.sidebarHeader}>
                <span className={styles.sidebarTitle}>Playgrounds</span>
                <ActionButton variant="secondary" className={styles.iconBtn} title="Collapse sidebar" onClick={() => setSidebarOpen(false)}>
                  «
                </ActionButton>
              </div>
              <ActionButton variant="secondary" className={styles.newBtn} onClick={handleNew}>
                + New Exercise
              </ActionButton>
              <input aria-label="Search saved playgrounds" className={styles.searchInput} type="text" placeholder="Search saved…" value={search} onChange={e => setSearch(e.target.value)} />
              <div className={styles.projectList} tabIndex={0} role="region" aria-label="Saved playgrounds">
                {!accessToken ? <div className={styles.emptyNote}>Log in to save and view your playgrounds.</div> : projects.length === 0 ? <div className={styles.emptyNote}>No saved playgrounds yet.</div> : projects.map(p => <div key={p.id} className={`${styles.projectItem} ${p.id === projectId ? styles.projectItemActive : ''}`} >
                      <button type="button" className={styles.projectInfo} aria-current={p.id === projectId ? "true" : undefined} onClick={() => openProject(p.id)}>
                        <div className={styles.projectName}>{p.title}</div>
                        <div className={styles.projectDate}>{formatDate(p.updated_at)}</div>
                      </button>
                      <ActionButton variant="danger" className={styles.deleteBtn} title={`Delete ${p.title}`} onClick={e => handleDelete(p.id, e)}>
                        ✕
                      </ActionButton>
                    </div>)}
              </div>
            </> : <ActionButton variant="secondary" className={styles.expandBtn} title="Expand sidebar" onClick={() => setSidebarOpen(true)}>
              »
            </ActionButton>}
        </div>}

      {}
      <div className={styles.mainArea}>
        <Toolbar className={styles.toolbar}><h1 className="cz-session-title">Playground</h1>
          {shareMode && <span className={styles.shareBadge}>Shared copy — edits won&apos;t affect the original</span>}
          <input aria-label="Playground title" className={styles.titleInput} type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Untitled" />
          <div className={styles.toolbarActions}><ThemeSwitch />
            <ActionButton variant="primary" className={styles.saveBtn} onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : shareMode ? 'Save a copy' : 'Save'}
            </ActionButton>
            <ActionButton variant="secondary" className={styles.shareBtn} onClick={handleShare} disabled={saving}>
              Share
            </ActionButton>
          </div>
        </Toolbar>

        <div className={styles.workspace} ref={workspaceRef}>
          <div className={styles.editorPane} style={{
          width: `${leftWidth}%`
        }}>
            <div className={styles.tabBar} role="group" aria-label="Editor language">
              {TABS.map(tab => <button key={tab.key} className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ''}`} aria-pressed={activeTab === tab.key} type="button" onClick={() => setActiveTab(tab.key)}>
                  {tab.label}
                </button>)}
            </div>
            <div className={styles.editorWrapper}>
              <Editor height="100%" path={activeTab} language={activeLanguage} value={valueForTab()} onChange={handleChange} options={{
              ariaLabel: `${activeLanguage} editor`,
              minimap: {
                enabled: false
              },
              fontSize: 14,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              wordWrap: 'on'
            }} />
            </div>

            <div className={`${styles.console} ${consoleOpen ? styles.consoleOpen : ''}`}>
              <div className={styles.consoleHeader}>
                <ActionButton variant="secondary" className={styles.consoleToggle} aria-expanded={consoleOpen} onClick={() => setConsoleOpen(o => !o)}>
                  <span className={`${styles.chevron} ${consoleOpen ? styles.chevronUp : ''}`}>▸</span>
                  Console
                  {logs.length > 0 && <span className={styles.logBadge}>{logs.length}</span>}
                </ActionButton>
                {consoleOpen && logs.length > 0 && <ActionButton variant="secondary" className={styles.clearBtn} onClick={() => setLogs([])}>Clear</ActionButton>}
              </div>
              {consoleOpen && <div className={styles.consoleBody} tabIndex={0} role="region" aria-label="Console output">
                  {logs.length === 0 ? <div className={styles.consoleEmpty}>Console output will appear here…</div> : logs.map(log => <div key={log.id} className={`${styles.logLine} ${styles[`log_${log.level}`] || ''}`}>
                        {log.message}
                      </div>)}
                </div>}
            </div>
          </div>

          <ResizeHandle containerRef={workspaceRef} value={leftWidth} onChange={setLeftWidth} min={15} max={85} label="Resize editor and preview" className={`${styles.resizer} ${isDragging ? styles.resizerActive : ''}`} onDraggingChange={setIsDragging}>
            <div className={styles.resizerGrip} />
          </ResizeHandle>

          <section className={styles.previewPane} aria-labelledby="playground-preview-title" style={{
          width: `${100 - leftWidth}%`
        }} ref={previewRef}>
            <header className={styles.previewHeader}>
              <h2 id="playground-preview-title">Preview</h2>
              {previewWidthPx > 0 && <span className={styles.widthIndicator} aria-label={`Preview width ${previewWidthPx} pixels`}>{previewWidthPx}px</span>}
            </header>
            <iframe className={styles.previewFrame} title="Live playground preview" sandbox="allow-scripts allow-modals" srcDoc={srcDoc} />
            {isDragging && <div className={styles.dragShield} />}
          </section>
        </div>
      </div>
      <ConfirmDialog />
    </PageContent>;
}
export default Playground;
