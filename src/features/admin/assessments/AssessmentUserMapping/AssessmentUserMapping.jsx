import "../assessmentAdmin.css";
import useOwnInstitution from '../../useOwnInstitution';
import { DialogLayer, DialogSurface } from '../../../../design/Dialog';
import { PageContent, ActionButton, Panel, FieldGroup, FieldRow, Toolbar } from "../../../../design/Primitives";
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApi } from '../../../../contexts/ApiContext';
import { API_ENDPOINTS } from "../../../../constants/constants.js";
import { toast } from 'react-toastify';
import Button from '../../../../components/Button/Button';
import Table from '../../../../components/Table/Table';
import ConfirmModal from '../../../../components/ConfirmModal/ConfirmModal';
import Pagination from '../../../../components/Pagination/Pagination';
import { InvitationControls, useInvitationDelivery } from '../../../../components/AssessmentInvitationControls';
function participantLabel(mapping) {
  return [mapping.user_name, mapping.user_email, `User #${mapping.user_id}`].filter(Boolean).join(' · ');
}

function attemptScore(mapping) {
  if (!['COMPLETED', 'SUBMITTED', 'DISQUALIFIED'].includes(mapping.status) ||
      mapping.percentage_score == null || mapping.percentage_score === '') return 'Ungraded';
  return `${mapping.percentage_score}%`;
}

function AssessmentUserMapping() {
  const ownInstitution = useOwnInstitution();
  const {
    adminId
  } = useParams();
  const navigate = useNavigate();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const [configData, setConfigData] = useState(null);
  const [userMappings, setUserMappings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [candidateType, setCandidateType] = useState('group');
  const [colleges, setColleges] = useState([]);
  const [collegeChoice, setSelectedCollege] = useState('');
  const selectedCollege = ownInstitution ?? collegeChoice;
  const [availableGroups, setAvailableGroups] = useState([]);
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [groupDegree, setGroupDegree] = useState('');
  const [groupDepartment, setGroupDepartment] = useState('');
  const [groupYear, setGroupYear] = useState('');
  const [availableUsers, setAvailableUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [mappedUserSearch, setMappedUserSearch] = useState('');
  const [debouncedMappedUserSearch, setDebouncedMappedUserSearch] = useState('');
  const [mappingsPage, setMappingsPage] = useState(1);
  const [mappingsPageSize, setMappingsPageSize] = useState(100);
  const [mappingsTotal, setMappingsTotal] = useState(0);
  const [showAddSection, setShowAddSection] = useState(false);
  const [addingUsers, setAddingUsers] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    type: null,
    mapping: null
  });
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [selectedAttemptByUser, setSelectedAttemptByUser] = useState({});
  const [extendModal, setExtendModal] = useState({
    isOpen: false,
    mapping: null,
    minutes: 5
  });
  const [extendLoading, setExtendLoading] = useState(false);
  const [configError, setConfigError] = useState(false);
  const [mappingError, setMappingError] = useState(false);
  const [statusTotals, setStatusTotals] = useState(null);
  const [candidateState, setCandidateState] = useState('idle');
  const [candidateRevision, setCandidateRevision] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [userTotal, setUserTotal] = useState(0);
  const [candidateError, setCandidateError] = useState('');
  const [retryMembers, setRetryMembers] = useState({});
  const [exporting, setExporting] = useState(false);
  const [extendError, setExtendError] = useState('');
  const mappingRequest = useRef(0);
  const candidateRequest = useRef(0);
  const addingLock = useRef(false);
  const headingRef = useRef(null);
  const addTriggerRef = useRef(null);
  const timingMode = configData?.timing_config?.timing_mode;
  const timingReady = ['OVERALL', 'SEGMENT_WISE', 'BOTH'].includes(timingMode);
  const getExtendTimeLabel = () => {
    if (timingMode === 'SEGMENT_WISE') return 'Extend segment time';
    if (timingMode === 'BOTH') return 'Extend overall & segment time';
    return 'Extend overall time';
  };
  const getExtendTimeDescription = () => {
    if (timingMode === 'SEGMENT_WISE') {
      return 'Adds minutes to the current segment timer only (segment-wise timing mode).';
    }
    if (timingMode === 'BOTH') {
      return 'Adds minutes to both the overall assessment timer and the current segment timer (both timing mode).';
    }
    return 'Adds minutes to the overall assessment timer only (overall timing mode).';
  };
  const getAuthHeader = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
  });
  const fetchConfig = useCallback(async signal => {
    setConfigData(null);
    setConfigError(false);
    if (!apiBaseUrl || !adminId) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/administrators/${adminId}`, { headers: getAuthHeader(), signal });
      if (!response.ok) throw new Error('Unable to load configuration');
      const data = await response.json();
      if (!signal?.aborted) setConfigData(data);
    } catch (error) {
      if (error.name !== 'AbortError') setConfigError(true);
    }
  }, [apiBaseUrl, adminId, accessToken]);
  const fetchMappings = useCallback(async () => {
    const request = ++mappingRequest.current;
    if (!apiBaseUrl || !adminId) return;
    setLoading(true);
    setMappingError(false);
    try {
      const params = new URLSearchParams({ page: String(mappingsPage), pageSize: String(mappingsPageSize) });
      if (debouncedMappedUserSearch.trim()) params.set('search', debouncedMappedUserSearch.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const response = await fetch(`${apiBaseUrl}/api/assessment/administrators/${adminId}/users?${params}`, { headers: getAuthHeader() });
      if (!response.ok) throw new Error('Unable to load users');
      const data = await response.json();
      if (request !== mappingRequest.current) return;
      setUserMappings(data.mappings || []);
      setStatusTotals(data.totals || null);
      setMappingsTotal(data.total ?? 0);
      if (data.page && data.page !== mappingsPage) setMappingsPage(data.page);
    } catch {
      if (request !== mappingRequest.current) return;
      setUserMappings([]);
      setMappingsTotal(0);
      setStatusTotals(null);
      setMappingError(true);
    } finally {
      if (request === mappingRequest.current) setLoading(false);
    }
  }, [apiBaseUrl, adminId, accessToken, mappingsPage, mappingsPageSize, debouncedMappedUserSearch, statusFilter]);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const fetchData = () => setRefreshRevision(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    fetchConfig(controller.signal);
    return () => controller.abort();
  }, [fetchConfig]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setMappingsPage(1);
      setDebouncedMappedUserSearch(mappedUserSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [mappedUserSearch]);
  useEffect(() => {
    fetchMappings();
    return () => { mappingRequest.current += 1; };
  }, [fetchMappings, refreshRevision]);
  const invitationDelivery = useInvitationDelivery({ apiBaseUrl, accessToken, adminId, fetchMappings, userMappings });
  useEffect(() => {
    if (!showAddSection || ownInstitution !== null) return;
    const controller = new AbortController();
    fetch(`${apiBaseUrl}${API_ENDPOINTS.INSTITUTIONS.ALL}`, { headers: getAuthHeader(), signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(data => setColleges((data.institutions || []).map(inst => typeof inst === 'string' ? inst : inst.name)))
      .catch(error => { if (error.name !== 'AbortError') toast.error('Unable to load institutions. Reopen Add Users to retry.'); });
    return () => controller.abort();
  }, [showAddSection, ownInstitution, apiBaseUrl, accessToken]);
  useEffect(() => {
    setSelectedGroups([]);
    setSelectedUsers([]);
    setRetryMembers({});
    setGroupSearch('');
    setUserSearch('');
    setGroupDegree('');
    setGroupDepartment('');
    setGroupYear('');
    setUserPage(1);
    setCandidateError('');
  }, [selectedCollege, adminId]);
  useEffect(() => {
    const request = ++candidateRequest.current;
    const controller = new AbortController();
    setAvailableGroups([]);
    setAvailableUsers([]);
    setUserTotal(0);
    setCandidateState(selectedCollege && showAddSection ? 'loading' : 'idle');
    if (!showAddSection || !selectedCollege) return;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ college: selectedCollege });
        let path = API_ENDPOINTS.GROUPS.LIST;
        if (candidateType === 'individual') {
          path = `/api/assessment/administrators/${adminId}/eligible-students`;
          params.set('search', userSearch);
          params.set('page', String(userPage));
        }
        const response = await fetch(`${apiBaseUrl}${path}?${params}`, { headers: getAuthHeader(), signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (request !== candidateRequest.current) return;
        if (candidateType === 'group') setAvailableGroups(data.groups || []);
        else {
          setAvailableUsers(data.users || []);
          setUserTotal(data.total || 0);
        }
        setCandidateState('ready');
      } catch (error) {
        if (error.name !== 'AbortError' && request === candidateRequest.current) setCandidateState('error');
      }
    }, candidateType === 'individual' ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); candidateRequest.current += 1; };
  }, [showAddSection, selectedCollege, candidateType, userSearch, userPage, apiBaseUrl, accessToken, adminId, candidateRevision]);
  const resetDraft = () => {
    setSelectedGroups([]);
    setSelectedUsers([]);
    setSelectedCollege('');
    setGroupSearch('');
    setUserSearch('');
    setGroupDegree('');
    setGroupDepartment('');
    setGroupYear('');
    setUserPage(1);
    setRetryMembers({});
    setCandidateError('');
  };
  const closeAdd = () => {
    if (addingLock.current) return;
    resetDraft();
    setShowAddSection(false);
    requestAnimationFrame(() => addTriggerRef.current?.focus());
  };
  const openAdd = () => {
    resetDraft();
    setShowAddSection(true);
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  const handleAddGroup = groupId => {
    if (!selectedGroups.includes(groupId)) {
      setSelectedGroups(prev => [...prev, groupId]);
      setGroupSearch('');
    }
  };
  const handleRemoveGroup = groupId => {
    setSelectedGroups(prev => prev.filter(id => id !== groupId));
  };
  const handleAddUser = user => {
    if (!selectedUsers.find(u => u.id === user.id)) {
      setSelectedUsers(prev => [...prev, user]);
      setUserSearch('');
    }
  };
  const handleRemoveUser = userId => {
    setSelectedUsers(prev => prev.filter(u => u.id !== userId));
  };
  const handleInviteUsers = async () => {
    if (addingLock.current || !selectedCollege || candidateState === 'loading') return;
    addingLock.current = true;
    setAddingUsers(true);
    setCandidateError('');
    const groups = {};
    const groupErrors = {};
    let userIds = [];
    try {
      if (candidateType === 'group') {
        for (const groupId of selectedGroups) {
          if (retryMembers[groupId]) {
            groups[groupId] = retryMembers[groupId];
            continue;
          }
          try {
            if (!availableGroups.some(group => group.id === groupId && group.college_name === selectedCollege)) {
              throw new Error('Group is outside the selected institution');
            }
            const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.GROUPS.GET(groupId)}`, { headers: getAuthHeader() });
            if (!response.ok) throw new Error('Unable to load group');
            const data = await response.json();
            if (data.group?.college_name !== selectedCollege) throw new Error('Group is outside the selected institution');
            groups[groupId] = (data.members || []).map(member => member.id ?? member.user_id).filter(Boolean);
            if (!groups[groupId].length) throw new Error('No members in this group');
          } catch (error) {
            groupErrors[groupId] = error.message;
          }
        }
        userIds = [...new Set(Object.values(groups).flat())];
      } else {
        userIds = selectedUsers.filter(user => user.college_name === selectedCollege).map(user => user.id);
      }
      let result = { success: [], skipped: [], failed: [] };
      if (userIds.length) {
        const response = await fetch(`${apiBaseUrl}/api/assessment/administrators/invite`, {
          method: 'POST', headers: getAuthHeader(),
          body: JSON.stringify({ administrator_id: Number(adminId), user_ids: userIds, college: selectedCollege })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to add users');
        result = data.result;
      }
      const failedIds = new Set((result.failed || []).map(item => String(item.user_id)));
      const failedGroups = {};
      for (const groupId of selectedGroups) {
        if (groupErrors[groupId]) continue;
        const failed = (groups[groupId] || []).filter(id => failedIds.has(String(id)));
        if (failed.length) failedGroups[groupId] = failed;
      }
      const unresolved = Object.keys(groupErrors).length || failedIds.size;
      const summary = `${result.success.length} added, ${result.skipped?.length || 0} already registered, ${failedIds.size} failed`;
      if (unresolved) {
        const failedGroupNames = Object.entries(groupErrors).map(([id, reason]) => `${availableGroups.find(group => String(group.id) === id)?.name || 'Group ' + id}: ${reason}`);
        const reasons = [...new Set((result.failed || []).map(item => item.error))];
        setCandidateError([summary, ...failedGroupNames, ...reasons].join('. '));
        setSelectedGroups(previous => previous.filter(id => groupErrors[id] || failedGroups[id]));
        setRetryMembers(failedGroups);
        setSelectedUsers(previous => previous.filter(user => failedIds.has(String(user.id))));
        toast.warning(summary);
      } else {
        toast.success(summary);
        resetDraft();
        setShowAddSection(false);
        requestAnimationFrame(() => addTriggerRef.current?.focus());
      }
      fetchData();
      setCandidateRevision(value => value + 1);
    } catch (error) {
      setCandidateError(error.message || 'Unable to add participants. Retry the remaining selection.');
    } finally {
      addingLock.current = false;
      setAddingUsers(false);
    }
  };
  const handleDownloadReport = async () => {
    if (!adminId || exporting) return;
    setExporting(true);
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.ASSESSMENTS.ADMIN_REPORT(adminId)}`, {
        headers: {
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        }
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        toast.error(errorData.error || 'Failed to download report');
        return;
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `assessment-report-${adminId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Error downloading report:', error);
      toast.error('Failed to download report');
    } finally {
      setExporting(false);
    }
  };
  const removeAttempt = async mappingId => {
    const response = await fetch(`${apiBaseUrl}/api/assessment/user-mappings/${mappingId}`, {
      method: 'DELETE',
      headers: getAuthHeader()
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || error?.message || 'Failed to remove attempt.');
    }
    toast.success('Attempt removed.');
    fetchData();
  };
  const refreshAttemptForAll = async () => {
    const response = await fetch(`${apiBaseUrl}/api/assessment/administrators/${adminId}/allow-reattempt-all`, {
      method: 'POST',
      headers: getAuthHeader()
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to refresh attempts for all users');
    }
    const data = await response.json();
    toast.success(data.message || `Created ${data.created} new attempt(s).`);
    fetchData();
  };
  const regradeSavedCode = async () => {
    const response = await fetch(`${apiBaseUrl}/api/assessment/administrators/${adminId}/regrade-saved-code`, {
      method: 'POST',
      headers: getAuthHeader()
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to regrade saved code');
    }
    const data = await response.json();
    toast.success(data.message || `Graded ${data.drafts_graded} saved submission(s).`);
    fetchData();
  };
  const allowReattempt = async mapping => {
    const response = await fetch(`${apiBaseUrl}/api/assessment/user-mappings/${mapping.id}/allow-reattempt`, {
      method: 'POST',
      headers: getAuthHeader()
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to allow reattempt');
    }
    const data = await response.json();
    toast.success(`Reattempt allowed! New attempt #${data.attempt_number} created.`);
    fetchData();
  };
  const refreshViolation = async mapping => {
    const response = await fetch(`${apiBaseUrl}/api/assessment/user-mappings/${mapping.id}/refresh-violation`, {
      method: 'POST',
      headers: getAuthHeader()
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to refresh violation');
    }
    const data = await response.json();
    toast.success(`Violation refreshed! User can now continue (Refresh count: ${data.refresh_violation_count})`);
    fetchData();
  };
  const openExtendModal = mapping => {
    if (!timingReady) return;
    setExtendError('');
    setExtendModal({
      isOpen: true,
      mapping,
      minutes: 5
    });
  };
  const closeExtendModal = () => {
    if (extendLoading) return;
    setExtendModal({
      isOpen: false,
      mapping: null,
      minutes: 5
    });
  };
  const handleExtendTime = async () => {
    const {
      mapping,
      minutes
    } = extendModal;
    if (!mapping) return;
    const parsedMinutes = Number(minutes);
    if (!timingReady || !Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 180) {
      setExtendError('Enter a whole number between 1 and 180 minutes');
      return;
    }
    setExtendError('');
    setExtendLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/user-mappings/${mapping.id}/extend-time`, {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({
          minutes: parsedMinutes
        })
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to extend time');
      }
      const data = await response.json();
      toast.success(data.message || `Added ${parsedMinutes} minute(s)`);
      setExtendModal({
        isOpen: false,
        mapping: null,
        minutes: 5
      });
      fetchMappings();
    } catch (error) {
      console.error('Error extending time:', error);
      setExtendError(error.message || 'Failed to extend time');
    } finally {
      setExtendLoading(false);
    }
  };
  const openConfirmModal = (type, mapping) => {
    setConfirmModal({
      isOpen: true,
      type,
      mapping
    });
  };
  const closeConfirmModal = () => {
    if (confirmLoading) return;
    setConfirmModal({
      isOpen: false,
      type: null,
      mapping: null
    });
  };
  const handleConfirmAction = async () => {
    setConfirmLoading(true);
    try {
      if (confirmModal.type === 'reattempt') {
        await allowReattempt(confirmModal.mapping);
      } else if (confirmModal.type === 'refresh') {
        await refreshViolation(confirmModal.mapping);
      } else if (confirmModal.type === 'remove') {
        await removeAttempt(confirmModal.mapping.id);
      } else if (confirmModal.type === 'refreshAll') {
        await refreshAttemptForAll();
      } else if (confirmModal.type === 'regradeSaved') {
        await regradeSavedCode();
      }
      closeConfirmModal();
    } finally {
      setConfirmLoading(false);
    }
  };
  const handleRefreshAttemptForAll = () => {
    openConfirmModal('refreshAll', null);
  };
  const handleRegradeSavedCode = () => {
    openConfirmModal('regradeSaved', null);
  };
  const getStatusBadgeClass = status => {
    const classes = {
      INVITED: 'invited',
      PENDING: 'pending',
      NOT_STARTED: 'pending',
      IN_PROGRESS: 'active',
      COMPLETED: 'completed',
      SUBMITTED: 'completed',
      EXPIRED: 'expired',
      PAUSED: 'paused',
      DISQUALIFIED: 'disqualified'
    };
    return classes[status] || '';
  };
  const formatDateTime = dateStr => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString();
  };
  const groupedUsers = useMemo(() => {
    const groups = new Map();
    userMappings.forEach(mapping => {
      const key = mapping.user_id;
      if (!groups.has(key)) {
        groups.set(key, {
          user_id: mapping.user_id,
          user_name: mapping.user_name,
          user_email: mapping.user_email,
          attempts: []
        });
      }
      groups.get(key).attempts.push(mapping);
    });
    return Array.from(groups.values()).map(group => {
      const attempts = [...group.attempts].sort((a, b) => (b.attempt_number || 0) - (a.attempt_number || 0));
      const selectedId = selectedAttemptByUser[group.user_id];
      const selectedAttempt = attempts.find(attempt => String(attempt.id) === selectedId) || attempts[0];
      return { ...group, attempts, selectedAttempt };
    });
  }, [userMappings, selectedAttemptByUser]);
  const displayedGroups = groupedUsers;
  const filteredGroups = useMemo(() => {
    const matches = (value, filter) => String(value ?? '').toLowerCase().includes(filter.trim().toLowerCase());
    return availableGroups.filter(group => matches(group.name, groupSearch) && matches(group.degree, groupDegree) &&
      matches(group.department, groupDepartment) && matches(group.passout_year, groupYear));
  }, [availableGroups, groupSearch, groupDegree, groupDepartment, groupYear]);
  const filteredAvailableUsers = availableUsers.filter(user => !selectedUsers.some(selected => selected.id === user.id));
  const confirmConfig = useMemo(() => {
    const mapping = confirmModal.mapping;
    const name = mapping ? `${participantLabel(mapping)}, attempt #${mapping.attempt_number}` : '';
    if (confirmModal.type === 'reattempt') {
      return {
        title: 'Allow Reattempt',
        message: <div className="warning-message">
            <span className="warning-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </span>
            <div>
              <div className="warning-title">Warning</div>
              <p>Allow {name} to reattempt this assessment? This will create a new attempt.</p>
            </div>
          </div>,
        confirmText: 'Proceed'
      };
    }
    if (confirmModal.type === 'refresh') {
      return {
        title: 'Refresh Violation',
        message: <div className="warning-message">
            <span className="warning-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </span>
            <div>
              <div className="warning-title">Warning</div>
              <p>Refresh violation for {name}? This will allow them to continue the assessment.</p>
            </div>
          </div>,
        confirmText: 'Proceed'
      };
    }
    if (confirmModal.type === 'remove') {
      return {
        title: 'Remove attempt',
        message: `Remove only attempt #${mapping.attempt_number} for ${participantLabel(mapping)}?\nScore: ${attemptScore(mapping)}. Other attempts will be kept.`,
        confirmText: 'Remove attempt'
      };
    }
    if (confirmModal.type === 'refreshAll') {
      return {
        title: 'Refresh Attempt for All',
        message: 'Create a new attempt for every user whose latest attempt is in progress, completed, submitted, or disqualified? Users who have not started yet will be skipped.',
        confirmText: 'Refresh All'
      };
    }
    if (confirmModal.type === 'regradeSaved') {
      return {
        title: 'Regrade Saved Code',
        message: 'Run saved-but-unsubmitted programming code against test cases for all users in this configuration and update their scores? Use this after a code execution outage.',
        confirmText: 'Regrade'
      };
    }
    return {
      title: '',
      message: '',
      confirmText: 'Proceed'
    };
  }, [confirmModal.mapping, confirmModal.type]);
  useEffect(() => {
    setSelectedAttemptByUser({});
  }, [adminId]);
  return <PageContent className="user-mapping-page" view="AssessmentUserMapping" backAction={<ActionButton variant="secondary" className="back-btn" onClick={() => navigate(window.history.state?.idx > 0 ? -1 : '/admin/assessments/management')} aria-label="Back to assessments">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </ActionButton>}>
      <Toolbar className="cz-context-bar"><div className="header-left"><div><span className="breadcrumb"><strong>{configData?.assessment_title || configData?.display_name || 'Assessment participants'}</strong></span>{configData?.assessment_title && configData.display_name && configData.assessment_title !== configData.display_name && <span className="assessment-roster-context">{configData.display_name}</span>}</div></div></Toolbar>

      {configError && <p role="alert">Assessment timing configuration could not be loaded. <button type="button" onClick={() => fetchConfig()}>Retry configuration</button></p>}
      {showAddSection && <div className="add-users-section">
          <div className="section-header">
            <h2 tabIndex={-1} ref={headingRef}>Add Users to Assessment</h2>
          </div>

          <Panel className="form-section">
            <fieldset disabled={addingUsers} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <FieldGroup className="form-group">
              <label id="candidate-mode">Add Users By</label>
              <div className="toggle-selector" role="group" aria-labelledby="candidate-mode">
                <button type="button" className={`toggle-option ${candidateType === 'group' ? 'active' : ''}`} aria-pressed={candidateType === 'group'} onClick={() => {
              if (candidateType === 'group') return;
              resetDraft();
              setCandidateType('group');
            }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                  <span>Group</span>
                </button>
                <button type="button" className={`toggle-option ${candidateType === 'individual' ? 'active' : ''}`} aria-pressed={candidateType === 'individual'} onClick={() => {
              if (candidateType === 'individual') return;
              resetDraft();
              setCandidateType('individual');
            }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                  <span>Individual Users</span>
                </button>
              </div>
            </FieldGroup>

            <FieldGroup className="form-group">
              <label htmlFor="roster-college">College <span className="required">*</span></label>
              {ownInstitution !== null ? <input id="roster-college" aria-label="Institution" readOnly value={ownInstitution} /> : <select id="roster-college" value={selectedCollege} onChange={e => {
            setSelectedCollege(e.target.value);
            setSelectedGroups([]);
            setSelectedUsers([]);
          }}>
                <option value="">Select College</option>
                {colleges.map(college => <option key={college} value={college}>{college}</option>)}
              </select>}
            </FieldGroup>

            {candidateType === 'group' ? <>
                <FieldRow className="form-row">
                  <FieldGroup className="form-group">
                    <label htmlFor="groupDegree">Degree (Optional)</label>
                    <input id="groupDegree" disabled={!selectedCollege} type="text" value={groupDegree} onChange={e => setGroupDegree(e.target.value)} placeholder="Enter degree" />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label htmlFor="groupDepartment">Department (Optional)</label>
                    <input id="groupDepartment" disabled={!selectedCollege} type="text" value={groupDepartment} onChange={e => setGroupDepartment(e.target.value)} placeholder="Enter department" />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label htmlFor="groupYear">Year (Optional)</label>
                    <input id="groupYear" disabled={!selectedCollege} type="text" value={groupYear} onChange={e => setGroupYear(e.target.value)} placeholder="Enter year" />
                  </FieldGroup>
                </FieldRow>

                <FieldGroup className="form-group">
                  <label htmlFor="group-search">Available Groups for {selectedCollege || 'Selected College'}</label>
                  <input id="group-search" disabled={!selectedCollege} type="text" value={groupSearch} onChange={e => setGroupSearch(e.target.value)} placeholder="Filter groups..." className="search-input" />
                </FieldGroup>

                <div className="available-groups-section">
                  {!selectedCollege ? <div className="no-groups-message">
                      Please select a college first
                    </div> : candidateState === 'loading' ? <p role="status">Loading groups…</p> : candidateState === 'error' ? <p role="alert">Unable to load groups. <button type="button" onClick={() => setCandidateRevision(value => value + 1)}>Retry</button></p> : availableGroups.length === 0 ? <div className="no-groups-message">
                      No groups available for this institution. Create groups first.
                    </div> : filteredGroups.length === 0 ? <p>No groups match these filters.</p> : <div className="groups-list">
                      {filteredGroups.map(group => {
                const isSelected = selectedGroups.includes(group.id);
                return <button type="button" aria-pressed={isSelected} key={group.id} className={`group-item ${isSelected ? 'selected' : ''}`} onClick={() => isSelected ? handleRemoveGroup(group.id) : handleAddGroup(group.id)}>
                            <div className="group-checkbox">
                              {isSelected ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="20 6 9 17 4 12"></polyline>
                                </svg> : null}
                            </div>
                            <div className="group-info">
                              <span className="group-name">{group.name}</span>
                              <span className="group-meta">
                                {[group.degree, group.department, group.passout_year && `Year ${group.passout_year}`].filter(Boolean).join(' · ') || 'No additional info'}
                              </span>
                            </div>
                            <span className="group-member-count">
                              {group.member_count || 0} members
                            </span>
                          </button>;
              })}
                    </div>}
                </div>

                {selectedGroups.length > 0 && <div className="selected-items">
                    <label>Selected Groups ({selectedGroups.length}):</label>
                    <div className="selected-tags">
                      {selectedGroups.map(groupId => {
                const group = availableGroups.find(g => g.id === groupId);
                return group ? <span key={groupId} className="selected-tag">
                            {group.name}
                            <ActionButton variant="secondary" type="button" onClick={() => handleRemoveGroup(groupId)} aria-label={`Remove ${group.name}`} className="remove-tag">
                              ×
                            </ActionButton>
                          </span> : null;
              })}
                    </div>
                  </div>}
              </> : <>
                <FieldGroup className="form-group">
                  <label htmlFor="user-search">Student name, email or roll number</label>
                  <input id="user-search" disabled={!selectedCollege} type="text" value={userSearch} onChange={e => { setUserPage(1); setUserSearch(e.target.value); }} placeholder="Search eligible students..." className="search-input" />
                  {candidateState === 'loading' && <p role="status">Loading eligible students…</p>}
                  {candidateState === 'error' && <p role="alert">Unable to load eligible students. <button type="button" onClick={() => setCandidateRevision(value => value + 1)}>Retry</button></p>}
                  {candidateState === 'ready' && filteredAvailableUsers.length === 0 && <p>No eligible students on this page.</p>}
                  {candidateState === 'ready' && filteredAvailableUsers.length > 0 && <div className="suggestions-dropdown">
                      {filteredAvailableUsers.map(user => <button type="button" key={user.id} className="suggestion-item" onClick={() => handleAddUser(user)}>
                          {user.name} ({user.email}) {user.roll_number && `· ${user.roll_number}`}
                        </button>)}
                    </div>}
                  {candidateState === 'ready' && userTotal > 25 && <Pagination currentPage={userPage} pageSize={25} totalCount={userTotal} onPageChange={setUserPage} />}
                </FieldGroup>

                {selectedUsers.length > 0 && <div className="selected-items">
                    <label>Selected Users:</label>
                    <div className="selected-tags">
                      {selectedUsers.map(user => <span key={user.id} className="selected-tag">
                          {user.name} ({user.email})
                          <ActionButton variant="secondary" type="button" onClick={() => handleRemoveUser(user.id)} aria-label={`Remove ${user.name} (${user.email})`} className="remove-tag">
                            ×
                          </ActionButton>
                        </span>)}
                    </div>
                  </div>}
              </>}

            {candidateError && <p role="alert">{candidateError}</p>}
            <div className="form-actions">
              <Button variant="secondary" onClick={closeAdd} disabled={addingUsers}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleInviteUsers} disabled={addingUsers || !selectedCollege || candidateState !== 'ready' || (candidateType === 'group' ? selectedGroups.length === 0 : selectedUsers.length === 0)}>
                {addingUsers ? 'Adding...' : 'Add Users'}
              </Button>
            </div>
            </fieldset>
          </Panel>
        </div>}

      <div className="stats-bar">
        <div className="stat">
          <span className="stat-value">{statusTotals?.total ?? '—'}</span>
          <span className="stat-label">Total Users</span>
        </div>
        <div className="stat">
          <span className="stat-value">{statusTotals?.pending ?? '—'}</span>
          <span className="stat-label">Pending</span>
        </div>
        <div className="stat">
          <span className="stat-value">{statusTotals?.inprogress ?? '—'}</span>
          <span className="stat-label">In Progress</span>
        </div>
        <div className="stat">
          <span className="stat-value">{statusTotals?.completed ?? '—'}</span>
          <span className="stat-label">Completed</span>
        </div>
        <div className="stat"><span className="stat-value">{statusTotals?.disqualified ?? '—'}</span><span className="stat-label">Disqualified</span></div>
      </div>

      <Toolbar className="filter-bar assessment-roster-tools" aria-label="Participant filters and actions"><div className="cz-filter-actions"><Button variant="outline" ref={addTriggerRef} disabled={addingUsers} onClick={showAddSection ? closeAdd : openAdd}>
            {showAddSection ? 'Cancel' : 'Add Users'}
          </Button><Button variant="secondary" onClick={handleDownloadReport} disabled={exporting}>
            {exporting ? 'Downloading…' : 'Download full report'}
          </Button><Button variant="secondary" onClick={handleRegradeSavedCode}>
            Regrade Saved Code
          </Button><Button variant="secondary" onClick={handleRefreshAttemptForAll}>
            Refresh Attempt for All
          </Button></div>
        <input type="search" aria-label="Search users" className="filter-search" placeholder="Search by name or email..." value={mappedUserSearch} onChange={e => setMappedUserSearch(e.target.value)} />
        <select aria-label="User status" value={statusFilter} onChange={e => {
        setStatusFilter(e.target.value);
        setMappingsPage(1);
      }}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="inprogress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="disqualified">Disqualified</option>
        </select>
      </Toolbar>

      <InvitationControls delivery={invitationDelivery} />
      {loading && <p role="status">Loading participants…</p>}
      {mappingError ? <div role="alert">Unable to load participants. <Button onClick={fetchData}>Retry</Button></div> :
      !loading && displayedGroups.length === 0 ? <div className="empty-state">
          <h3>{statusFilter !== 'all' || debouncedMappedUserSearch ? 'No matching users' : 'No users found'}</h3>
          {statusFilter !== 'all' || debouncedMappedUserSearch ?
            <Button onClick={() => { setMappedUserSearch(''); setDebouncedMappedUserSearch(''); setStatusFilter('all'); setMappingsPage(1); }}>Clear filters</Button> :
            <Button variant="primary" onClick={openAdd}>Add Users</Button>}
        </div> : !loading && <div className="users-table">
          <Table mobileCards aria-label="Assessment User Mapping" stickyActions>
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Progress</th>
                <th>Score</th>
                <th>Activity (local time)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedGroups.map(group => {
            const mapping = group.selectedAttempt;
            const isLatest = mapping === group.attempts[0];
            if (!mapping) return null;
            return <tr key={group.user_id}>
                  <td>
                    <div className="user-cell">
                      <div className="user-avatar" aria-hidden="true">
                        {group.user_name?.charAt(0) || group.user_email?.charAt(0) || '?'}
                      </div>
                      <div className="user-info">
                        <span className="user-name">{group.user_name || 'Unknown'}</span>
                        <span className="user-email" title={group.user_email}>{group.user_email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="assessment-attempt-number">Attempt {mapping.attempt_number ?? "—"}</span>
                    <span className={`status-badge ${getStatusBadgeClass(mapping.status)}`}>
                      {mapping.status?.replaceAll('_', ' ') || 'UNKNOWN'}
                    </span>
                  </td>
                  <td>
                    <div className="attempt-cell">
                      <select aria-label={`Review attempt for ${participantLabel(mapping)}`} className="attempt-select" value={mapping.id} onChange={e => {
                        const value = e.target.value;
                        setSelectedAttemptByUser(prev => ({
                          ...prev,
                          [group.user_id]: value === String(group.attempts[0].id) ? undefined : value
                        }));
                      }}>
                        {group.attempts.map((attempt, index) => <option key={attempt.id} value={attempt.id}>
                            {index === 0 ? 'Latest' : 'History'} #{attempt.attempt_number} - {attemptScore(attempt)}
                          </option>)}
                      </select>
                      {!isLatest && <span>Read only. Select the latest attempt to make changes.</span>}
                    </div>
                  </td>
                  <td>
                    <div className="progress-report-cell">
                      {['IN_PROGRESS', 'COMPLETED', 'SUBMITTED', 'DISQUALIFIED'].includes(mapping.status) ? <ActionButton variant="secondary" className="progress-icon-btn" onClick={() => navigate(`/admin/assessments/progress/${mapping.id}`)} aria-label={`View progress for ${participantLabel(mapping)}, attempt ${mapping.attempt_number}`} title="View Detailed Progress">
                          {mapping.status === 'DISQUALIFIED' ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20" className="text-danger">
                              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                              <line x1="12" y1="9" x2="12" y2="13" />
                              <line x1="12" y1="17" x2="12.01" y2="17" />
                            </svg> : mapping.status === 'IN_PROGRESS' ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20" className="text-primary">
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 6 12 12 16 14" />
                            </svg> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20" className="text-success">
                              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                              <polyline points="22 4 12 14.01 9 11.01" />
                            </svg>}
                        </ActionButton> : '-'}
                    </div>
                  </td>
                  <td>
                    {['COMPLETED', 'SUBMITTED', 'DISQUALIFIED'].includes(mapping.status) && mapping.percentage_score != null ? <span className={mapping.passed ? 'score passed' : 'score failed'}>
                        {Math.round(mapping.percentage_score)}%
                      </span> : '-'}
                  </td>
                  <td className="attempt-times">
                    {mapping.assessment_started_time && <span>Started {formatDateTime(mapping.assessment_started_time)}</span>}
                    {mapping.submitted_at && <span>Submitted {formatDateTime(mapping.submitted_at)}</span>}
                    {!mapping.assessment_started_time && !mapping.submitted_at && '—'}
                  </td>
                  <td>
                    <div className="action-buttons">
                      {isLatest && ['NOT_STARTED', 'INVITED', 'PENDING'].includes(mapping.status) && <ActionButton variant="secondary" className="action-btn invite" disabled={!invitationDelivery.summary?.available || invitationDelivery.busy || ['sent', 'sending'].includes(mapping.invitation_delivery_status)} onClick={() => invitationDelivery.setConfirmation({ mapping })} aria-label={mapping.invitation_delivery_status === 'sent' ? 'Invitation accepted by email provider' : mapping.invitation_delivery_status === 'sending' ? 'Invitation awaiting confirmation' : mapping.invitation_delivery_status === 'failed' ? `Retry invitation for ${participantLabel(mapping)}` : `Send invitation for ${participantLabel(mapping)}`} title={mapping.invitation_delivery_status === 'sent' ? 'Invitation accepted by email provider' : mapping.invitation_delivery_status === 'sending' ? 'Invitation awaiting confirmation' : mapping.invitation_delivery_status === 'failed' ? 'Retry failed invitation' : invitationDelivery.summary?.available ? 'Send invitation' : 'Email invitations unavailable'}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                          </svg>
                        </ActionButton>}
                      {['COMPLETED', 'SUBMITTED', 'DISQUALIFIED'].includes(mapping.status) && <ActionButton variant="secondary" className="action-btn view" onClick={() => navigate(`/admin/assessments/results/${mapping.id}`)} aria-label={`View results for ${participantLabel(mapping)}, attempt ${mapping.attempt_number}`} title="View Results">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </ActionButton>}
                      {isLatest && <>
                      {mapping.status === 'IN_PROGRESS' && <ActionButton variant="secondary" className="action-btn extend-time" disabled={!timingReady} onClick={() => openExtendModal(mapping)} aria-label={`${getExtendTimeLabel()} for ${participantLabel(mapping)}, attempt ${mapping.attempt_number}`} title={timingReady ? getExtendTimeLabel() : 'Timing configuration unavailable'}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                            <line x1="12" y1="8" x2="12" y2="16" />
                            <line x1="8" y1="12" x2="16" y2="12" />
                          </svg>
                        </ActionButton>}
                      {['IN_PROGRESS', 'COMPLETED', 'SUBMITTED', 'DISQUALIFIED'].includes(mapping.status) && <ActionButton variant="secondary" className="action-btn reattempt" onClick={() => openConfirmModal('reattempt', mapping)} aria-label={`Allow a reattempt for ${participantLabel(mapping)}`} title="Allow Reattempt">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <polyline points="23 4 23 10 17 10" />
                            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                          </svg>
                        </ActionButton>}
                      {mapping.status === 'DISQUALIFIED' && <ActionButton variant="secondary" className="action-btn refresh-violation" onClick={() => openConfirmModal('refresh', mapping)} aria-label={`Refresh violations for ${participantLabel(mapping)}, attempt ${mapping.attempt_number}`} title="Refresh Violation - Allow user to continue">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <path d="M21 2v6h-6" />
                            <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                            <path d="M3 22v-6h6" />
                            <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                          </svg>
                        </ActionButton>}
                      <ActionButton variant="danger" className="action-btn delete" onClick={() => openConfirmModal('remove', mapping)} title="Remove attempt" aria-label={`Remove attempt #${mapping.attempt_number} for ${participantLabel(mapping)}`}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </ActionButton>
                      </>}
                    </div>
                  </td>
                </tr>;
          })}
            </tbody>
          </Table>
          <Pagination currentPage={mappingsPage} pageSize={mappingsPageSize} totalCount={mappingsTotal} onPageChange={setMappingsPage} onPageSizeChange={size => {
        setMappingsPageSize(size);
        setMappingsPage(1);
      }} />
        </div>}

      <ConfirmModal isOpen={confirmModal.isOpen} onClose={closeConfirmModal} onConfirm={handleConfirmAction} title={confirmConfig.title} message={confirmConfig.message} confirmText={confirmConfig.confirmText} cancelText="Cancel" disabled={confirmLoading} />

      {<DialogLayer open={Boolean(extendModal.isOpen)} className="extend-time-overlay" onClose={closeExtendModal} busy={extendLoading}>{Boolean(extendModal.isOpen) ? <>
          <DialogSurface className="extend-time-modal">
            <h3>{getExtendTimeLabel()}</h3>
            <p className="extend-time-user">
              {extendModal.mapping && `${participantLabel(extendModal.mapping)}, attempt #${extendModal.mapping.attempt_number}`}
            </p>
            <p className="extend-time-desc">{getExtendTimeDescription()}</p>
            <label className="extend-time-label" htmlFor="extend-minutes">
              Minutes to add
            </label>
            <input id="extend-minutes" type="number" min="1" max="180" step="1" disabled={extendLoading} aria-invalid={Boolean(extendError)} aria-describedby={extendError ? 'extend-error' : undefined} value={extendModal.minutes} onChange={e => setExtendModal(prev => ({
          ...prev,
          minutes: e.target.value
        }))} className="extend-time-input" />
            {extendError && <p id="extend-error" role="alert">{extendError}</p>}
            <div className="extend-time-actions">
              <Button variant="secondary" onClick={closeExtendModal} disabled={extendLoading}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleExtendTime} disabled={extendLoading}>
                {extendLoading ? 'Saving...' : 'Extend Time'}
              </Button>
            </div>
          </DialogSurface>
        </> : null}</DialogLayer>}
    </PageContent>;
}
export default AssessmentUserMapping;
