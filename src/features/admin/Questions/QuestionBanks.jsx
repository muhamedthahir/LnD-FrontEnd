import './questionWorkspace.css';
import { ActionButton, FieldGroup, PageContent, Toolbar } from "../../../design/Primitives";
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useApi } from '../../../contexts/ApiContext';
import { API_ENDPOINTS } from "../../../constants/constants.js";
import Pagination from '../../../components/Pagination/Pagination';
import Table from '../../../components/Table/Table';
import ConfirmModal from '../../../components/ConfirmModal/ConfirmModal';
import { stripHtml } from "../../../pages/admin/Questions/questionUtils.js";
function QuestionBanks() {
  const navigate = useNavigate();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const [questionBanks, setQuestionBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [bankToDelete, setBankToDelete] = useState(null);
  const abortControllerRef = useRef(null);
  const fetchQuestionBanks = useCallback(async () => {
    if (!apiBaseUrl) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    try {
      setLoading(true);
      const offset = (currentPage - 1) * pageSize;
      const url = new URL(`${apiBaseUrl}${API_ENDPOINTS.QUESTION_BANKS.LIST}`);
      url.searchParams.append('limit', pageSize.toString());
      url.searchParams.append('offset', offset.toString());
      if (search) url.searchParams.append('search', search);
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        },
        signal: abortControllerRef.current.signal
      });
      if (response.ok) {
        const data = await response.json();
        setQuestionBanks(data.questionBanks || []);
        setTotalCount(data.total || 0);
      } else {
        toast.error('Failed to fetch question banks');
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Error fetching question banks:', error);
        toast.error('Failed to fetch question banks');
      }
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, accessToken, currentPage, pageSize, search]);
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchQuestionBanks();
    }, search ? 300 : 0);
    return () => {
      clearTimeout(timer);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchQuestionBanks]);
  const getStatusBadgeClass = statusName => {
    switch (statusName?.toUpperCase()) {
      case 'PUBLISHED':
        return 'status-published';
      case 'DRAFT':
        return 'status-draft';
      case 'REVIEW':
        return 'status-review';
      default:
        return '';
    }
  };
  const handleDeleteConfirm = async () => {
    if (!bankToDelete?.id) return;
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.QUESTION_BANKS.DELETE(bankToDelete.id)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        }
      });
      if (response.ok) {
        toast.success('Question bank deleted');
        fetchQuestionBanks();
      } else {
        const data = await response.json().catch(() => ({}));
        toast.error(data.error || 'Failed to delete question bank');
      }
    } catch (error) {
      console.error('Error deleting question bank:', error);
      toast.error('Failed to delete question bank');
    }
    setBankToDelete(null);
  };
  return <PageContent className="questions-page" view="QuestionBanks">


      <div className="table-card">
        <Toolbar className="table-filters question-filter-bar" aria-label="Search question banks and actions"><FieldGroup className="filter-group">
            <label>Search question banks</label>
            <input type="text" placeholder="Search question banks..." value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(1); }} className="search-input" />
          </FieldGroup>
          <div className="cz-filter-actions"><ActionButton variant="primary" className="btn-primary" onClick={() => navigate('/admin/questions/banks/create')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Create Question Bank
        </ActionButton></div>
        </Toolbar>

        <div className="table-container" aria-busy={loading}>
          {loading ? <div className="loading-state">Loading question banks...</div> : questionBanks.length === 0 ? <div className="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <h3>No Question Banks Found</h3>
              <p>{search ? "Try a different search." : "Create your first question bank to organize questions."}</p>
              {search && <ActionButton onClick={() => { setSearch(''); setCurrentPage(1); }}>Clear search</ActionButton>}
            </div> : <Table mobileCards aria-label="Question Banks" stickyActions>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Institution</th>
                  <th>Status</th>
                  <th>Questions</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {questionBanks.map(bank => <tr key={bank.id}>
                    <td className="name-cell"><Link className="question-name-link" to={`/admin/questions/banks/${bank.id}`}>{bank.name}</Link></td>
                    <td className="description-cell">
                      {bank.description ? stripHtml(bank.description) : '-'}
                    </td>
                    <td>{bank.institution_name || '-'}</td>
                    <td>
                      <span className={`status-badge ${getStatusBadgeClass(bank.status_name)}`}>
                        {bank.status_name}
                      </span>
                    </td>
                    <td>{bank.question_count || 0}</td>
                    <td>{new Date(bank.created_at).toLocaleDateString()}</td>
                    <td className="actions-cell">
                      <ActionButton variant="secondary" type="button" className="action-btn view" onClick={e => {
                  e.stopPropagation();
                  navigate(`/admin/questions/banks/${bank.id}`);
                }} aria-label={`View ${bank.name}`} title="View">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </ActionButton>
                      <ActionButton variant="secondary" type="button" className="action-btn edit" onClick={e => {
                  e.stopPropagation();
                  navigate(`/admin/questions/banks/${bank.id}/edit`);
                }} aria-label={`Edit ${bank.name}`} title="Edit">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </ActionButton>
                      <ActionButton variant="danger" type="button" className="btn-delete" onClick={e => {
                  e.stopPropagation();
                  setBankToDelete(bank);
                }} aria-label={`Delete ${bank.name}`} title="Delete">
                        Delete
                      </ActionButton>
                    </td>
                  </tr>)}
              </tbody>
            </Table>}
        </div>

        {!loading && totalCount > 0 && <div className="pagination-wrapper">
            <Pagination currentPage={currentPage} pageSize={pageSize} totalCount={totalCount} itemName="question banks" onPageChange={setCurrentPage} onPageSizeChange={size => { setPageSize(size); setCurrentPage(1); }} />
          </div>}
      </div>
      <ConfirmModal isOpen={!!bankToDelete} onClose={() => setBankToDelete(null)} onConfirm={handleDeleteConfirm} title="Delete Question Bank" message={bankToDelete ? `Are you sure you want to delete "${bankToDelete.name}"? This action cannot be undone.` : 'Are you sure you want to delete this question bank?'} confirmText="Delete" cancelText="Cancel" />
    </PageContent>;
}
export default QuestionBanks;
