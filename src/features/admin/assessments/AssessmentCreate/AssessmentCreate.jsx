import "../assessmentAdmin.css";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import useOwnInstitution from '../../useOwnInstitution';
import { ActionButton, FieldGroup, FieldRow, PageContent, Panel } from '../../../../design/Primitives';
import { createViewStyles } from '../../../../design/viewStyles';
import { useApi } from '../../../../contexts/ApiContext';
import { API_ENDPOINTS } from '../../../../constants/constants.js';

const styles = createViewStyles('AssessmentCreate');
const listPath = '/admin/assessments/management';

function AssessmentCreate() {
  const ownInstitution = useOwnInstitution();
  const navigate = useNavigate();
  const { apiBaseUrl, accessToken } = useApi();
  const token = accessToken || localStorage.getItem('accessToken');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [institutionId, setInstitutionId] = useState('');
  const [institutions, setInstitutions] = useState([]);
  const [optionsStatus, setOptionsStatus] = useState('loading');
  const [retry, setRetry] = useState(0);
  const [titleError, setTitleError] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(false);
  const titleInput = useRef(null);
  const outcome = useRef(null);
  const submitted = useRef(false);
  const mounted = useRef(false);
  const locked = saving || created;
  const dirty = Boolean(title || description || institutionId);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useLayoutEffect(() => {
    setInstitutionId('');
    setInstitutions([]);
    setOptionsStatus('loading');
    if (ownInstitution !== null || !apiBaseUrl) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function loadOptions() {
      try {
        const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.INSTITUTIONS.ALL}`, {
          signal, headers: { Authorization: `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Unable to load institutions');
        const data = await response.json();
        const rows = data?.institutions ?? data;
        if (!Array.isArray(rows) || rows.some(row => row?.id == null || typeof row.name !== 'string')) {
          throw new Error('Invalid institution list');
        }
        if (signal.aborted) return;
        setInstitutions(rows);
        setOptionsStatus('ready');
      } catch {
        if (!signal.aborted) setOptionsStatus('error');
      }
    }
    loadOptions();
    return () => controller.abort();
  }, [apiBaseUrl, token, ownInstitution, retry]);

  useEffect(() => {
    if (saveError || created) outcome.current?.focus();
  }, [saveError, created]);

  function cancel() {
    if (submitted.current && !created) return;
    if (created || !dirty || window.confirm('Discard your changes and return to Assessments?')) {
      navigate(listPath);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitted.current) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError(true);
      titleInput.current.focus();
      return;
    }
    const edit = event.nativeEvent.submitter?.value === 'edit';
    const payload = { title: trimmedTitle, description };
    if (ownInstitution === null && institutionId) payload.institution_id = institutionId;

    submitted.current = true;
    setSaving(true);
    setSaveError('');
    let response;
    try {
      response = await fetch(`${apiBaseUrl}/api/assessment/assessments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Draft creation failed');
    } catch {
      if (!mounted.current) return;
      submitted.current = false;
      setSaving(false);
      setSaveError(response ? 'Could not save the draft. Please try again.' :
        'Could not confirm the save. Check Assessments before trying again.');
      return;
    }

    // A successful POST is final even when its response cannot open the editor.
    if (!mounted.current) return;
    try {
      let destination = listPath;
      if (edit) {
        const data = await response.json();
        const id = data?.assessment?.id;
        if (!['string', 'number'].includes(typeof id) || !/^[1-9]\d*$/.test(String(id))) {
          throw new Error('Missing assessment ID');
        }
        destination = `/admin/assessments/${id}/edit`;
      }
      if (!mounted.current) return;
      await navigate(destination, { replace: true });
      toast.success('Draft saved.');
    } catch {
      if (!mounted.current) return;
      setSaving(false);
      setCreated(true);
    }
  }

  return <PageContent className={styles.assessmentCreatePage} view="AssessmentCreate"
    backAction={<ActionButton className={styles.backBtn} aria-label="Back to Assessments" onClick={cancel} disabled={saving}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
    </ActionButton>}>
    {created ? <div className={styles.formCard}>
      <p ref={outcome} tabIndex={-1} role="status">Draft saved. Open Assessments to continue editing it.</p>
      <a href={listPath}>Open Assessments</a>
    </div> : <form className={styles.createContent} onSubmit={handleSubmit} noValidate>
      <Panel className={styles.formCard}>
        <div className={styles.formSection}>
          <h2>Basic information</h2>
          <FieldGroup className={styles.formGroup}>
            <label htmlFor="title">Assessment title <span className={styles.required}>*</span></label>
            <input id="title" ref={titleInput} required disabled={locked} value={title}
              className={titleError ? styles.error : ''} placeholder="Enter a descriptive title for your assessment"
              onChange={event => {
                setTitle(event.target.value);
                if (event.target.value.trim()) setTitleError(false);
              }} />
            {titleError && <span role="alert" className={styles.errorText}>Enter an assessment title.</span>}
          </FieldGroup>
          <FieldGroup className={styles.formGroup}>
            <label htmlFor="description">Description</label>
            <textarea id="description" disabled={locked} value={description} onChange={event => setDescription(event.target.value)}
              placeholder="Describe what this assessment covers and its objectives" rows="4" />
          </FieldGroup>
        </div>
        <div className={styles.formSection}>
          <h2>Institution assignment</h2>
          <FieldRow className={styles.formRow}>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="institution">Institution</label>
              {ownInstitution !== null ?
                <input id="institution" readOnly disabled={locked} value={ownInstitution || 'Your institution'} /> :
                <select id="institution" disabled={locked || optionsStatus !== 'ready' || !institutions.length}
                  value={institutionId} onChange={event => setInstitutionId(event.target.value)}>
                  <option value="">No institution</option>
                  {institutions.map(inst => <option key={inst.id} value={inst.id}>{inst.name}</option>)}
                </select>}
              <small className={styles.helpText}>{ownInstitution !== null ?
                'Your institution is assigned automatically.' : 'Leave blank to save without an institution.'}</small>
              {ownInstitution === null && optionsStatus === 'loading' && <span role="status">Loading institutions…</span>}
              {ownInstitution === null && optionsStatus === 'ready' && !institutions.length &&
                <span role="status">No institutions available.</span>}
              {ownInstitution === null && optionsStatus === 'error' && <div role="alert">
                Could not load institutions. <ActionButton disabled={locked} onClick={() => setRetry(count => count + 1)}>Retry</ActionButton>
              </div>}
            </FieldGroup>
          </FieldRow>
        </div>
        <p className="assessment-draft-note">After saving, you can add segments, questions and timing settings in the assessment editor.</p>
      </Panel>
      <div className="assessment-save-status" role="status">{saving && 'Saving draft…'}</div>
      {saveError && <p ref={outcome} tabIndex={-1} role="alert" className={styles.errorText}>{saveError}</p>}
      <div className={styles.actionBar}>
        <ActionButton type="button" onClick={cancel} disabled={locked}>Cancel</ActionButton>
        <div className={styles.actionGroup}>
          <ActionButton type="submit" value="list" variant="outline" disabled={locked}>Save draft &amp; return to list</ActionButton>
          <ActionButton type="submit" value="edit" variant="primary" disabled={locked}>Save draft &amp; add segments</ActionButton>
        </div>
      </div>
    </form>}
  </PageContent>;
}
export default AssessmentCreate;
