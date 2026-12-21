import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import Button from './Button/Button';
import ConfirmModal from './ConfirmModal/ConfirmModal';

export function useInvitationDelivery({ apiBaseUrl, accessToken, adminId, fetchMappings, userMappings }) {
  const [summary, setSummary] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const busyRef = useRef(false);
  const headers = useCallback(() => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken || localStorage.getItem('accessToken')}`
  }), [accessToken]);
  const base = `${apiBaseUrl}/api/assessment`;
  const refresh = useCallback(async () => {
    if (!apiBaseUrl || !adminId) return;
    try {
      const response = await fetch(`${base}/administrators/${adminId}/invitations`, { headers: headers() });
      setSummary(response.ok ? await response.json() : { available: false });
    } catch {
      setSummary({ available: false });
    }
  }, [base, apiBaseUrl, adminId, headers]);

  useEffect(() => { refresh(); }, [refresh, userMappings]);

  const send = async ({ mapping, retryFailed = false } = {}) => {
    if (busyRef.current || !summary?.available) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const path = mapping ? `user-mappings/${mapping.id}/send-invitation` : `administrators/${adminId}/send-all-invitations`;
      const response = await fetch(`${base}/${path}`, {
        method: 'POST', headers: headers(), body: JSON.stringify({ retry_failed: retryFailed })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Invitation request failed');
      const results = mapping ? [data] : data.results;
      const counts = Object.fromEntries(['sent', 'failed', 'unknown', 'skipped', 'ineligible', 'unavailable'].map(status => [status, results.filter(result => result.status === status).length]));
      const message = `${counts.sent} accepted by email provider, ${counts.failed} failed, ${counts.unknown} awaiting confirmation, ${counts.skipped + counts.ineligible + counts.unavailable} skipped.`;
      if (counts.failed || counts.unknown || counts.unavailable) toast.warning(message);
      else if (counts.sent) toast.success(message);
      else toast.info(message);
      setConfirmation(null);
    } catch (error) {
      toast.error(error.message);
      throw error;
    } finally {
      await Promise.allSettled([fetchMappings(), refresh()]);
      busyRef.current = false;
      setBusy(false);
    }
  };
  return { summary, busy, confirmation, setConfirmation, send };
}

export function InvitationControls({ delivery }) {
  const { summary, busy, confirmation, setConfirmation, send } = delivery;
  if (!summary?.available && !confirmation) return <p>Email invitations are unavailable. Share assessment details with participants directly.</p>;
  const pending = (summary?.unsent || 0) + (summary?.failed || 0);
  const count = confirmation?.mapping ? 1 : confirmation?.retryFailed ? summary?.failed : pending;
  return <div className="cz-filter-actions invitation-actions">
    <p aria-live="polite">{summary?.unsent || 0} unsent, {summary?.failed || 0} failed, {summary?.sent || 0} accepted by email provider, {summary?.sending || 0} awaiting confirmation.</p>
    <Button variant="secondary" disabled={busy || !pending} onClick={() => setConfirmation({ retryFailed: false })}>Send Pending Invitations ({pending})</Button>
    <Button variant="secondary" disabled={busy || !summary?.failed} onClick={() => setConfirmation({ retryFailed: true })}>Retry Failed ({summary?.failed || 0})</Button>
    <ConfirmModal isOpen={Boolean(confirmation)} onClose={() => !busy && setConfirmation(null)} onConfirm={() => send(confirmation)}
      title={confirmation?.retryFailed ? 'Retry failed invitations' : 'Send assessment invitations'}
      message={confirmation?.mapping ? `Send an invitation for attempt #${confirmation.mapping.attempt_number} to ${confirmation.mapping.user_email}?` : `Send email to ${count || 0} pending participant(s) across the assessment configuration?`}
      confirmText="Send email" disabled={busy} />
  </div>;
}
