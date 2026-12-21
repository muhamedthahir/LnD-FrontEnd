import { ActionButton } from "../../../design/Primitives";
import { createViewStyles } from "../../../design/viewStyles";
const styles = createViewStyles("BulkResetModal");
import { useCallback, useEffect, useRef, useState } from 'react';
import { DialogLayer, DialogSurface } from '../../../design/Dialog';
import { authenticatedFetch } from "../../../utils/api.js";
import { validateBulkReset } from "../../../pages/admin/Users/bulkResetValidation.js";
const PAGE_SIZE = 50;
export default function BulkResetModal({
  apiBaseUrl,
  accessToken,
  onClose,
  onSuccess,
  request = authenticatedFetch
}) {
  const [search, setSearch] = useState('');
  const [debouncing, setDebouncing] = useState(false);
  const [offset, setOffset] = useState(0);
  const [groups, setGroups] = useState([]);
  const [total, setTotal] = useState(0);
  const [group, setGroup] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const dialogRef = useRef(null);
  const busyRef = useRef(false);
  const selectGroup = useCallback(target => {
    setGroup(target);
    setPassword('');
    setConfirmation('');
    setError('');
  }, []);
  const clearResults = useCallback(() => {
    selectGroup(null);
    setLoading(true);
    setLoadError('');
    setGroups([]);
    setTotal(0);
  }, [selectGroup]);
  const changePage = nextOffset => {
    clearResults();
    setOffset(nextOffset);
  };
  useEffect(() => {
    if (!debouncing) return;
    const timer = setTimeout(() => setDebouncing(false), 250);
    return () => clearTimeout(timer);
  }, [search, debouncing]);
  useEffect(() => {
    if (!apiBaseUrl || debouncing) return;
    const controller = new AbortController();
    clearResults();
    const params = new URLSearchParams({
      search: search.trim(),
      limit: String(PAGE_SIZE),
      offset: String(offset)
    });
    request(`/api/admin/users/bulk-reset/groups?${params}`, {
      signal: controller.signal
    }, apiBaseUrl, accessToken).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load groups.');
      if (!controller.signal.aborted) {
        setGroups(data.groups || []);
        setTotal(data.total || 0);
      }
    }).catch(err => {
      if (!controller.signal.aborted) setLoadError(err.message || 'Unable to load groups.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [apiBaseUrl, accessToken, search, debouncing, offset, retry, request, clearResults]);
  const submit = async event => {
    event.preventDefault();
    if (busyRef.current || loading || loadError) return;
    const validation = validateBulkReset({
      group,
      password,
      confirmation
    });
    setError(validation);
    if (validation) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const response = await request('/api/admin/users/bulk-reset-password', {
        method: 'POST',
        body: JSON.stringify({
          groupId: group.id,
          password
        })
      }, apiBaseUrl, accessToken);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to reset passwords.');
      setPassword('');
      setConfirmation('');
      onSuccess(data);
    } catch (err) {
      setError(err.message || 'The request could not be completed. Check the connection before trying again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return <DialogLayer busy={busy} onClose={onClose} className={styles.overlay} onClick={() => {
    if (!busyRef.current) onClose();
  }}>
      <DialogSurface ref={dialogRef} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="bulk-reset-title" tabIndex={-1} onClick={event => event.stopPropagation()}>
        <header className={styles.header}>
          <h2 id="bulk-reset-title">Bulk reset passwords</h2>
          <ActionButton variant="secondary" type="button" aria-label="Close bulk password reset" onClick={onClose} disabled={busy}>×</ActionButton>
        </header>
        <form onSubmit={submit} className={styles.form}>
          <p>Choose a group to reset all members’ passwords. Members won’t receive an email.</p>
          <label htmlFor="bulk-group-search">Find a group</label>
          <input id="bulk-group-search" type="search" value={search} disabled={busy} placeholder="Search group or institution" onChange={event => {
          setSearch(event.target.value);
          setDebouncing(true);
          changePage(0);
        }} />
          <label htmlFor="bulk-group">Group</label>
          <select id="bulk-group" required value={group?.id || ''} disabled={busy || loading || !!loadError} onChange={event => {
          selectGroup(groups.find(item => String(item.id) === event.target.value) || null);
        }}>
            <option value="">{loading ? 'Loading groups…' : 'Select a group'}</option>
            {groups.map(item => <option key={item.id} value={item.id}>{item.name} — {item.college_name} ({item.member_count} users)</option>)}
          </select>
          {loadError ? <div role="alert" className={styles.error}>{loadError} <ActionButton variant="secondary" type="button" onClick={() => setRetry(value => value + 1)}>Retry</ActionButton></div> : !loading && !groups.length ? <p role="status">No groups found.</p> : null}
          {total > PAGE_SIZE && <div className={styles.pagination}>
            <ActionButton variant="secondary" type="button" disabled={busy || loading || offset === 0} onClick={() => changePage(Math.max(0, offset - PAGE_SIZE))}>Previous groups</ActionButton>
            <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
            <ActionButton variant="secondary" type="button" disabled={busy || loading || offset + PAGE_SIZE >= total} onClick={() => changePage(offset + PAGE_SIZE)}>Next groups</ActionButton>
          </div>}
          {group && <p className={styles.summary} role="status"><strong>{group.name} — {group.college_name}</strong> · {group.member_count} users</p>}
          <label htmlFor="bulk-password">New password</label>
          <input id="bulk-password" type="password" autoComplete="new-password" required minLength={6} value={password} disabled={busy || !group} onChange={event => setPassword(event.target.value)} aria-describedby="bulk-password-help" />
          <small id="bulk-password-help">At least 6 characters. Users can sign in with this password after the reset.</small>
          <label htmlFor="bulk-password-confirm">Confirm new password</label>
          <input id="bulk-password-confirm" type="password" autoComplete="new-password" required value={confirmation} disabled={busy || !group} onChange={event => setConfirmation(event.target.value)} />
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <footer className={styles.actions}>
            <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</ActionButton>
            <ActionButton variant="primary" type="submit" className="btn-primary" disabled={busy || loading || !group || Number(group.member_count) === 0 || !!loadError}>{busy ? 'Resetting…' : `Reset ${group ? `${group.member_count} users’ ` : ''}passwords`}</ActionButton>
          </footer>
        </form>
      </DialogSurface>
    </DialogLayer>;
}
