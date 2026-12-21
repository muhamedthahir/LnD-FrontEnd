import "../assessmentAdmin.css";
import { Toolbar, FieldGroup, ActionButton, PageContent } from "../../../../design/Primitives";
import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../../../../contexts/ApiContext';
import Button from '../../../../components/Button/Button';
import Pagination from '../../../../components/Pagination/Pagination';
import Table from '../../../../components/Table/Table';
function AssessmentManagement() {
  const { apiBaseUrl, accessToken, isLoading: configuring } = useApi();
  const navigate = useNavigate();
  const searchInput = useRef(null);
  const [query, setQuery] = useState({ search: '', selectedStatus: '', currentPage: 1, pageSize: 10 });
  const { search, selectedStatus, currentPage, pageSize } = query;
  const request = useMemo(() => ({ query, apiBaseUrl, accessToken }), [query, apiBaseUrl, accessToken]);
  const [result, setResult] = useState(null);
  const loading = configuring || result?.request !== request;
  const error = !loading && result.error;
  const assessments = loading || error ? [] : result.rows;
  const totalCount = result?.total ?? 0;

  function updateQuery(changes, debounce = false) {
    setQuery(previous => ({ ...previous, ...changes, debounce }));
  }

  useEffect(() => {
    if (configuring) return;
    if (!apiBaseUrl) {
      setResult({ request, error: 'The assessment service is unavailable.' });
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const params = new URLSearchParams({ page: currentPage, pageSize });
        if (search.trim()) params.set('search', search.trim());
        if (selectedStatus) params.set('status', selectedStatus);
        const response = await fetch(`${apiBaseUrl}/api/assessment/assessments?${params}`, {
          signal,
          headers: { Authorization: `Bearer ${accessToken || localStorage.getItem('accessToken')}` }
        });
        if (!response.ok) throw new Error('Failed to fetch assessments');
        const { assessments: rows, total } = await response.json();
        if (signal.aborted) return;
        if (!Array.isArray(rows) || !Number.isSafeInteger(total) || total < rows.length ||
            rows.some(row => !row?.id || typeof row.title !== 'string')) {
          throw new Error('Invalid assessment list');
        }
        const lastPage = Math.max(1, Math.ceil(total / pageSize));
        if (currentPage > lastPage) {
          setQuery(previous => previous === query ? { ...query, currentPage: lastPage, debounce: false } : previous);
          return;
        }
        setResult({ request, rows, total });
      } catch {
        if (!signal.aborted) setResult({ request, error: 'Could not load assessments. Please try again.' });
      }
    }

    const timer = query.debounce && search.trim() ? setTimeout(load, 300) : null;
    if (timer === null) load();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [apiBaseUrl, accessToken, configuring, request, query, search, selectedStatus, currentPage, pageSize]);
  const formatStatus = status => {
    if (typeof status !== 'string' || !status) return '—';
    return status.charAt(0) + status.slice(1).toLowerCase();
  };
  const formatDuration = seconds => {
    if (seconds == null || !Number.isFinite(Number(seconds))) return '—';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };
  const handleClearFilters = () => {
    updateQuery({ search: '', selectedStatus: '', currentPage: 1 });
    searchInput.current?.focus();
  };
  const hasActiveFilters = Boolean(search.trim() || selectedStatus);
  return <PageContent className="assessment-management-page" view="AssessmentManagement">
      <div className="assessments-table-card">
          <div className="table-container">
            <div className="filters-section">
              <Toolbar className="filters assessment-list-tools" aria-label="Assessment filters and actions">
                <FieldGroup className="filter-group">
                  <label>Search assessments</label>
                  <input type="text" className="filter-input" ref={searchInput} placeholder="Title, ID or description" value={search} onChange={e => updateQuery({ search: e.target.value, currentPage: 1 }, true)} />
                </FieldGroup>
                <FieldGroup className="filter-group">
                  <label>Status</label>
                  <select className="filter-select" value={selectedStatus} onChange={e => updateQuery({ selectedStatus: e.target.value, currentPage: 1 })}>
                    <option value="">All</option>
                    <option value="DRAFT">Draft</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </FieldGroup>
                {hasActiveFilters && <ActionButton variant="secondary" type="button" onClick={handleClearFilters} className="btn-clear-filters" title="Clear all filters">
                    <svg viewBox="64 64 896 896" focusable="false" width="1em" height="1em" fill="currentColor" aria-hidden="true">
                      <path d="M899.1 869.6l-53-305.6H864c14.4 0 26-11.6 26-26V346c0-14.4-11.6-26-26-26H618V138c0-14.4-11.6-26-26-26H432c-14.4 0-26 11.6-26 26v182H160c-14.4 0-26 11.6-26 26v192c0 14.4 11.6 26 26 26h17.9l-53 305.6a25.95 25.95 0 0025.6 30.4h723c1.5 0 3-.1 4.4-.4a25.88 25.88 0 0021.2-30zM204 390h272V182h72v208h272v104H204V390zm468 440V674c0-4.4-3.6-8-8-8h-48c-4.4 0-8 3.6-8 8v156H416V674c0-4.4-3.6-8-8-8h-48c-4.4 0-8 3.6-8 8v156H202.8l45.1-260H776l45.1 260H672z"></path>
                    </svg>
                    Clear filters
                  </ActionButton>}
                <div className="cz-filter-actions">
                  <Button variant="primary" onClick={() => navigate('/admin/assessments/create')}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    Create Assessment
                  </Button>
                </div>
              </Toolbar>
            </div>

            <div role="status" className={loading ? 'loading' : 'cz-sr-only'}>
              {loading ? (result ? 'Updating assessments…' : 'Loading assessments…') :
                !error && `${totalCount} assessment${totalCount === 1 ? '' : 's'} found`}
            </div>
            {error && <div className="assessment-directory-error" role="alert">
              <p>{error}</p>
              <Button variant="secondary" onClick={() => updateQuery({})}>Retry</Button>
            </div>}
            {!loading && !error && totalCount === 0 && (!hasActiveFilters ? <div className="empty-state">
          <div className="empty-state-icon">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </div>
          <h2>No Assessments Found</h2>
          <p>Get started by creating your first assessment.</p>
          <Button variant="primary" onClick={() => navigate('/admin/assessments/create')}>
            Create Assessment
          </Button>
        </div> : <div className="empty-state filtered-empty">
                <h2>No Assessments Match Your Filters</h2>
                <p>Try adjusting your filters or create a new assessment.</p>
              </div>)}
            <div className="table-wrapper" aria-busy={loading} hidden={!loading && !assessments.length}>
                <Table mobileCards aria-label="Assessment Management" stickyActions variant="embedded">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Segments</th>
                      <th>Duration</th>
                      <th>Configurations</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessments.map(assessment => <tr key={assessment.id}>
                        <td>
                          <ActionButton variant="secondary" type="button" className="assessment-name-link" onClick={() => navigate(`/admin/assessments/${assessment.id}/edit`)}>
                            {assessment.title}
                          </ActionButton>
                          <div className="assessment-meta">{assessment.unique_id}</div>
                        </td>
                        <td>{assessment.segment_count ?? '—'}</td>
                        <td>{formatDuration(assessment.total_duration)}</td>
                        <td>{assessment.config_count ?? '—'}</td>
                        <td><span className="status-badge assessment-status" data-status={assessment.status}>{formatStatus(assessment.status)}</span></td>
                        <td>{assessment.created_at && Number.isFinite(Date.parse(assessment.created_at)) ? new Date(assessment.created_at).toLocaleDateString() : '—'}</td>
                        <td>
                          <div className="action-buttons">
                            <ActionButton variant="secondary" type="button" className="btn-edit" onClick={() => navigate(`/admin/assessments/${assessment.id}/edit`)} title={`Edit ${assessment.title} (${assessment.unique_id || assessment.id})`}>
                              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            </ActionButton>
                          </div>
                        </td>
                      </tr>)}
                  </tbody>
                </Table>
              </div>

            {totalCount > 0 && <div className="pagination-wrapper">
                <Pagination currentPage={currentPage} pageSize={pageSize} totalCount={totalCount} itemName="assessments" onPageChange={currentPage => updateQuery({ currentPage })} onPageSizeChange={pageSize => updateQuery({ pageSize, currentPage: 1 })} />
              </div>}
          </div>
        </div>
    </PageContent>;
}
export default AssessmentManagement;
