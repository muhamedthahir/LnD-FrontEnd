import "../assessmentAdmin.css";
import { applyBulkMarks, createMarkQueue, enteredMarks, markFields, markRow, overrideEnabled } from './markWrites';
import useOwnInstitution from '../../useOwnInstitution';
import { DialogLayer, DialogSurface } from "../../../../design/Dialog";
import { PageContent, ActionButton, FieldGroup, FieldRow, Toolbar } from "../../../../design/Primitives";
import { createViewStyles } from "../../../../design/viewStyles";
const styles = createViewStyles("AssessmentEdit");
import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useApi } from '../../../../contexts/ApiContext';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import Button from '../../../../components/Button/Button';
import Toggle from '../../../../components/Toggle/Toggle';
import ConfirmModal from '../../../../components/ConfirmModal/ConfirmModal';
import Dropdown from '../../../../components/Dropdown/Dropdown';
import { useConfirmModal } from '../../../../hooks/useConfirmModal';
import { useAutoLoadMasterData } from "../../../../hooks/useMasterData.js";
import Table from '../../../../components/Table/Table';
function AssessmentEdit() {
  const { id } = useParams();
  return <AssessmentEditor key={id} id={id} />;
}

function AssessmentEditor({ id }) {
  const ownInstitution = useOwnInstitution();
  const navigate = useNavigate();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const {
    confirm,
    ConfirmDialog
  } = useConfirmModal();
  const {
    questionTypes,
    languages
  } = useSelector(state => state.masterData);
  useAutoLoadMasterData();
  const [assessment, setAssessment] = useState(null);
  const [segments, setSegments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') === 'segments' ? 'segments' : 'details');
  const [expandedSegment, setExpandedSegment] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const segmentWrite = useRef(false);
  const [segmentBusy, setSegmentBusy] = useState(false);
  const [segmentReadStatus, setSegmentReadStatus] = useState({});
  const segmentReads = useRef(new Map());
  const startSegmentWrite = () => {
    if (segmentWrite.current) return false;
    segmentWrite.current = true;
    setSegmentBusy(true);
    return true;
  };
  const finishSegmentWrite = () => {
    segmentWrite.current = false;
    setSegmentBusy(false);
  };
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [currentSegmentForQuestions, setCurrentSegmentForQuestions] = useState(null);
  const questionRead = useRef(null);
  const pickerBusyRef = useRef(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [questionPage, setQuestionPage] = useState(0);
  const [questionTotal, setQuestionTotal] = useState(0);
  const [questionError, setQuestionError] = useState(null);
  const [questionRetry, setQuestionRetry] = useState(0);
  const [bankError, setBankError] = useState(null);
  const [levelError, setLevelError] = useState(null);
  const mounted = useRef(false);
  const assessmentRead = useRef(null);
  const [draft, setDraft] = useState({});
  const [pendingAction, setPendingAction] = useState(null);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const savedDetails = {
    title: assessment?.title ?? '',
    description: assessment?.description ?? '',
    institution_id: assessment?.institution_id ?? ''
  };
  const formData = { ...savedDetails, ...draft };
  const dirty = Object.keys(draft).length > 0;
  const editDetail = (field, value) => {
    const next = { ...draft, [field]: value };
    if (String(savedDetails[field]) === value) delete next[field];
    setDraft(next);
  };
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      assessmentRead.current?.abort();
      segmentReads.current.forEach(controller => controller.abort());
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = event => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const [showSegmentModal, setShowSegmentModal] = useState(false);
  const [editingSegment, setEditingSegment] = useState(null);
  const [segmentForm, setSegmentForm] = useState({
    name: '',
    description: '',
    segment_duration: 1800,
    allow_back_navigation: true,
    is_locked: false,
    negative_marking_enabled: null,
    question_source: 'POOL',
    question_bank_id: '',
    allowed_language_ids: []
  });
  const [availableQuestions, setAvailableQuestions] = useState([]);
  const [selectedQuestions, setSelectedQuestions] = useState({});
  const [questionBanks, setQuestionBanks] = useState([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [questionFilters, setQuestionFilters] = useState({
    search: '',
    level: ''
  });
  const [levels, setLevels] = useState([]);
  const [localMarks, setLocalMarks] = useState({});
  const [queueMarks] = useState(createMarkQueue);
  const [toggling, setToggling] = useState({});
  const [bulkBusy, setBulkBusy] = useState({});
  const [bulkMarks, setBulkMarks] = useState({});
  const [institutions, setInstitutions] = useState([]);
  const getAuthHeader = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
  });
  const isProgrammingOnlySegment = segment => {
    if (!segment) return false;
    const mcq = Number(segment.mcq_question_count ?? segment.mcq_questions?.length ?? 0);
    const programming = Number(segment.programming_question_count ?? segment.programming_questions?.length ?? 0);
    return mcq === 0 && programming > 0;
  };
  const selectedBank = questionBanks.find(bank => String(bank.id) === String(segmentForm.question_bank_id));
  const showProgrammingLanguageRestriction = segmentForm.question_source === 'BANK'
    ? Number(selectedBank?.question_count) > 0 && Number(selectedBank?.programming_question_count) === Number(selectedBank?.question_count)
    : Boolean(editingSegment && isProgrammingOnlySegment(editingSegment));
  const fetchAssessment = useCallback(async () => {
    if (!mounted.current || !apiBaseUrl || !id) return;
    assessmentRead.current?.abort();
    const controller = new AbortController();
    assessmentRead.current = controller;
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}`, {
        signal: controller.signal,
        headers: getAuthHeader()
      });
      if (!response.ok) throw new Error('Failed to fetch assessment');
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data?.id == null || String(data.id) !== id) throw new Error('Unexpected assessment ID');
      setAssessment(data);
      setSegments(data.segments || []);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Error fetching assessment:', error);
      toast.error('Failed to fetch assessment');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [apiBaseUrl, id, accessToken]);
  const fetchDropdowns = async () => {
    try {
      const instRes = await fetch(`${apiBaseUrl}/api/institutions/all`, {
        headers: getAuthHeader()
      });
      if (instRes.ok) {
        const data = await instRes.json();
        setInstitutions(data.institutions || data || []);
      }
    } catch (error) {
      console.error('Error fetching dropdowns:', error);
    }
  };
  useEffect(() => {
    fetchAssessment();
    fetchDropdowns();
    return () => assessmentRead.current?.abort();
  }, [fetchAssessment]);
  const poolCount = segment => (segment.programming_questions?.length ?? Number(segment.programming_question_count || 0)) +
    (segment.mcq_questions?.length ?? Number(segment.mcq_question_count || 0));
  const publishIssue = segments.length === 0 ? 'Add at least one segment.' :
    segments.some(segment => segment.question_source === 'BANK' ? !segment.question_bank_id : !poolCount(segment)) ?
      'Each segment needs a question pool or a question bank.' : '';
  const publishDisabled = Boolean(publishIssue || publishing || detailsBusy || segmentBusy || pickerBusy || Object.values(bulkBusy).some(Boolean) || Object.values(toggling).some(Boolean));
  const handlePublishAssessment = async () => {
    if (publishDisabled) return;
    setPublishing(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}/status`, {
        method: 'PATCH',
        headers: getAuthHeader(),
        body: JSON.stringify({
          status: 'PUBLISHED'
        })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to publish assessment');
      }
      toast.success('Assessment published successfully!');
      setShowPublishConfirm(false);
      fetchAssessment();
    } catch (error) {
      console.error('Error publishing assessment:', error);
      toast.error(error.message || 'Failed to publish assessment');
    } finally {
      setPublishing(false);
    }
  };
  const handleDuplicateAssessment = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}/duplicate`, {
        method: 'POST',
        headers: getAuthHeader()
      });
      if (!response.ok) throw new Error('Failed to duplicate assessment');
      const data = await response.json();
      if (!mounted.current) return;
      toast.success('Assessment duplicated successfully!');
      if (data?.assessment?.id) {
        navigate(`/admin/assessments/${data.assessment.id}/edit`);
      }
    } catch (error) {
      console.error('Error duplicating assessment:', error);
      toast.error('Failed to duplicate assessment');
    }
  };
  const handleArchiveAssessment = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}/status`, {
        method: 'PATCH',
        headers: getAuthHeader(),
        body: JSON.stringify({
          status: 'ARCHIVED'
        })
      });
      if (!response.ok) throw new Error('Failed to archive assessment');
      toast.success('Assessment archived successfully!');
      fetchAssessment();
    } catch (error) {
      console.error('Error archiving assessment:', error);
      toast.error('Failed to archive assessment');
    }
  };
  const handleDeleteAssessment = async () => {
    const ok = await confirm({
      title: 'Delete assessment',
      message: 'Are you sure you want to delete this assessment? This action cannot be undone.',
      confirmText: 'Delete'
    });
    if (!ok) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (!response.ok) throw new Error('Failed to delete assessment');
      if (!mounted.current) return;
      toast.success('Assessment deleted successfully!');
      navigate('/admin/assessments/management');
    } catch (error) {
      console.error('Error deleting assessment:', error);
      toast.error('Failed to delete assessment');
    }
  };
  const handleSaveDetails = async () => {
    if (!mounted.current || detailsBusy) return false;
    if (!formData.title.trim()) { toast.error('Assessment title is required'); return false; }
    setDetailsBusy(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/assessments/${id}`, {
        method: 'PUT',
        headers: getAuthHeader(),
        body: JSON.stringify({ title: formData.title.trim(), description: formData.description, ...(ownInstitution === null && { institution_id: formData.institution_id || null }) })
      });
      if (!response.ok) throw new Error('Failed to update assessment');
      if (!mounted.current) return false;
      setAssessment(current => ({ ...current, ...formData }));
      setDraft({});
      toast.success('Assessment details updated!');
      fetchAssessment();
      return true;
    } catch (error) {
      console.error('Error updating assessment:', error);
      toast.error('Failed to update assessment');
      return false;
    } finally {
      setDetailsBusy(false);
    }
  };
  const runAction = async action => {
    if (!mounted.current || detailsBusy) return;
    setDetailsBusy(true);
    try {
      await action();
    } finally {
      setDetailsBusy(false);
    }
  };
  const requestAction = action => {
    if (detailsBusy) return;
    if (dirty) setPendingAction(() => action);
    else runAction(action);
  };
  const continueAction = async save => {
    if (save && !(await handleSaveDetails())) return;
    if (!save) setDraft({});
    setPendingAction(null);
    runAction(pendingAction);
  };
  const handleAddSegment = () => {
    setEditingSegment(null);
    setSegmentForm({
      name: '',
      description: '',
      segment_duration: 1800,
      allow_back_navigation: true,
      is_locked: false,
      negative_marking_enabled: null,
      question_source: 'POOL',
      question_bank_id: '',
      allowed_language_ids: []
    });
    fetchQuestionBanks();
    setShowSegmentModal(true);
  };
  const handleEditSegment = segment => {
    setEditingSegment(segment);
    setSegmentForm({
      name: segment.name,
      description: segment.description || '',
      segment_duration: segment.segment_duration,
      allow_back_navigation: segment.allow_back_navigation,
      is_locked: segment.is_locked,
      negative_marking_enabled: segment.negative_marking_enabled ?? null,
      question_source: segment.question_source || 'POOL',
      question_bank_id: segment.question_bank_id || '',
      allowed_language_ids: Array.isArray(segment.allowed_language_ids) ? segment.allowed_language_ids : []
    });
    fetchQuestionBanks();
    setShowSegmentModal(true);
  };
  const handleSaveSegment = async () => {
    if (!segmentForm.name.trim()) {
      toast.error('Segment name is required');
      return;
    }
    if (segmentForm.question_source === 'BANK' && !segmentForm.question_bank_id) {
      toast.error('Please select a question bank for this segment');
      return;
    }
    if (!Number.isSafeInteger(segmentForm.segment_duration / 60) || segmentForm.segment_duration <= 0) {
      toast.error('Enter a positive whole number of minutes');
      return;
    }
    if (!startSegmentWrite()) return;
    const payload = {
      name: segmentForm.name.trim(),
      description: segmentForm.description || '',
      segment_duration: segmentForm.segment_duration,
      allow_back_navigation: segmentForm.allow_back_navigation,
      question_source: segmentForm.question_source,
      question_bank_id: segmentForm.question_source === 'BANK' ? segmentForm.question_bank_id : null,
      allowed_language_ids: showProgrammingLanguageRestriction ? segmentForm.allowed_language_ids || [] : null
    };
    try {
      if (editingSegment) {
        const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${editingSegment.id}`, {
          method: 'PUT',
          headers: {
            ...getAuthHeader(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to update segment');
        }
        toast.success('Segment updated!');
      } else {
        const response = await fetch(`${apiBaseUrl}/api/assessment/segments`, {
          method: 'POST',
          headers: {
            ...getAuthHeader(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            ...payload,
            assessment_id: id
          })
        });
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to create segment');
        }
        toast.success('Segment created!');
      }
      setShowSegmentModal(false);
      await fetchAssessment();
    } catch (error) {
      console.error('Error saving segment:', error);
      toast.error(error.message || 'Failed to save segment');
    } finally { finishSegmentWrite(); }
  };
  const handleDeleteSegment = async segmentId => {
    const ok = await confirm({
      title: 'Delete segment',
      message: 'Are you sure you want to delete this segment?',
      confirmText: 'Delete'
    });
    if (!ok || !startSegmentWrite()) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${segmentId}`, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (!response.ok) throw new Error('Failed to delete segment');
      toast.success('Segment deleted!');
      setSegments(prev => prev.filter(segment => segment.id !== segmentId));
      setExpandedSegment(prev => prev === segmentId ? null : prev);
      await fetchAssessment();
    } catch (error) {
      console.error('Error deleting segment:', error);
      toast.error('Failed to delete segment');
    } finally { finishSegmentWrite(); }
  };
  const handleReorderSegment = async (segmentId, direction) => {
    if (!startSegmentWrite()) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${segmentId}/reorder`, {
        method: 'PATCH',
        headers: getAuthHeader(),
        body: JSON.stringify({
          direction
        })
      });
      if (!response.ok) throw new Error('Failed to reorder segment');
      await fetchAssessment();
    } catch (error) {
      console.error('Error reordering segment:', error);
      toast.error('Failed to reorder segment');
    } finally { finishSegmentWrite(); }
  };
  const fetchQuestionBanks = async () => {
    setBankError(null);
    try {
      const banks = [];
      const limit = 100;
      while (true) {
        const response = await fetch(`${apiBaseUrl}/api/question-banks?limit=${limit}&offset=${banks.length}`, { headers: getAuthHeader() });
        if (!response.ok) throw new Error('Unable to load question banks');
        const data = await response.json();
        if (!Array.isArray(data.questionBanks)) throw new Error('Invalid question bank results');
        banks.push(...data.questionBanks);
        if (!data.questionBanks.length || banks.length >= Number(data.total)) break;
      }
      if (mounted.current) setQuestionBanks(banks);
    } catch (error) {
      setBankError(error.message);
    }
  };
  const fetchLevels = async () => {
    setLevelError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/api/master-data/levels`, { headers: getAuthHeader() });
      if (!response.ok) throw new Error('Unable to load levels');
      const data = await response.json();
      const rows = data.levels || data;
      if (!Array.isArray(rows)) throw new Error('Invalid level results');
      if (mounted.current) setLevels(rows);
    } catch (error) {
      setLevelError(error.message);
    }
  };
  const getQuestionType = question => {
    let detectedType = null;
    if (question.question_type_name) {
      detectedType = question.question_type_name;
    }
    if (!detectedType && question.question_type_id) {
      const typeFromId = questionTypes?.find(t => t.id === question.question_type_id)?.name;
      if (typeFromId) {
        detectedType = typeFromId;
      }
    }
    if (!detectedType && question.type_name) {
      detectedType = question.type_name;
    }
    if (!detectedType && question.question_type) {
      detectedType = question.question_type;
    }
    if (!detectedType) {
      if (question.programming_question_id || question.is_programming) {
        detectedType = 'Programming';
      } else if (question.mcq_question_id || question.is_mcq) {
        if (question.is_multiselect || question.allow_multiple_answers || question.multiple_correct) {
          detectedType = 'Multiselect';
        } else {
          detectedType = 'MCQ';
        }
      }
    }
    if (detectedType) {
      const normalized = detectedType.toLowerCase().trim();
      if (normalized === 'programming' || normalized.includes('programming') || normalized.includes('coding')) {
        return 'Programming';
      } else if (normalized === 'multiselect' || normalized.includes('multiselect') || normalized.includes('multiple select') || normalized.includes('multiple choice multiple')) {
        return 'Multiselect';
      } else if (normalized === 'mcq' || normalized.includes('mcq') || normalized.includes('multiple choice') || normalized.includes('single select')) {
        return 'MCQ';
      }
      const capitalized = detectedType.charAt(0).toUpperCase() + detectedType.slice(1).toLowerCase();
      if (['Programming', 'MCQ', 'Multiselect'].includes(capitalized)) {
        return capitalized;
      }
      if (['Programming', 'MCQ', 'Multiselect'].includes(detectedType)) {
        return detectedType;
      }
      return detectedType;
    }
    if (questionTypes && questionTypes.length > 0 && question.question_type_id) {
      const foundType = questionTypes.find(t => t.id === question.question_type_id);
      if (foundType) {
        const normalized = foundType.name.toLowerCase().trim();
        if (normalized.includes('programming') || normalized.includes('coding')) {
          return 'Programming';
        } else if (normalized.includes('multiselect') || normalized.includes('multiple select')) {
          return 'Multiselect';
        } else if (normalized.includes('mcq') || normalized.includes('multiple choice')) {
          return 'MCQ';
        }
        return foundType.name;
      }
    }
    return 'Unknown';
  };
  const pageSize = 50;
  const selectedCount = Object.keys(selectedQuestions).length;
  const currentPool = segments.find(segment => segment.id === currentSegmentForQuestions);
  const existingIds = new Set([
    ...(currentPool?.programming_questions || []).map(q => String(q.question_id)),
    ...(currentPool?.mcq_questions || []).map(q => String(q.question_id))
  ]);
  const isSelectable = question => ['Programming', 'MCQ', 'Multiselect'].includes(getQuestionType(question)) && !existingIds.has(String(question.id));
  const visibleSelectable = availableQuestions.filter(isSelectable);
  const areAllVisibleSelected = visibleSelectable.length > 0 && visibleSelectable.every(q => selectedQuestions[q.id]);
  const toggleQuestionSelection = question => {
    if (pickerBusyRef.current || !isSelectable(question)) return;
    setSelectedQuestions(prev => {
      const next = { ...prev };
      if (next[question.id]) delete next[question.id];
      else next[question.id] = { id: question.id, type: getQuestionType(question) };
      return next;
    });
  };
  const toggleSelectAllQuestions = () => {
    if (pickerBusyRef.current) return;
    setSelectedQuestions(prev => {
      const next = { ...prev };
      visibleSelectable.forEach(q => {
        if (areAllVisibleSelected) delete next[q.id];
        else next[q.id] = { id: q.id, type: getQuestionType(q) };
      });
      return next;
    });
  };
  const updateQuestionFilter = (field, value) => {
    questionRead.current?.abort();
    setAvailableQuestions([]);
    setLoadingQuestions(true);
    setQuestionPage(0);
    setQuestionFilters(previous => ({ ...previous, [field]: value }));
  };
  useEffect(() => {
    if (!showQuestionModal) return;
    const controller = new AbortController();
    questionRead.current = controller;
    setLoadingQuestions(true);
    setQuestionError(null);
    setAvailableQuestions([]);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ limit: String(pageSize), offset: String(questionPage * pageSize) });
        if (questionFilters.level) params.set('level_id', questionFilters.level);
        if (questionFilters.search) params.set('search', questionFilters.search);
        if (questionFilters.questionType) params.set('question_type_id', questionFilters.questionType);
        if (questionFilters.questionBank) params.set('question_bank_id', questionFilters.questionBank);
        const response = await fetch(`${apiBaseUrl}/api/questions?${params}`, { headers: getAuthHeader(), signal: controller.signal });
        if (!response.ok) throw new Error('Unable to load questions');
        const data = await response.json();
        if (!Array.isArray(data.questions) || !Number.isFinite(Number(data.total))) throw new Error('Invalid question results');
        if (!controller.signal.aborted) {
          setAvailableQuestions(data.questions);
          setQuestionTotal(Number(data.total));
        }
      } catch (error) {
        if (!controller.signal.aborted) setQuestionError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoadingQuestions(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showQuestionModal, questionPage, questionFilters, questionRetry, apiBaseUrl, accessToken]);
  const updateQuestionInState = (segmentId, questionId, type, updates) => {
    setSegments(prevSegments => prevSegments.map(segment => {
      if (segment.id !== segmentId) return segment;
      const questionKey = type === 'PROGRAMMING' ? 'programming_questions' : 'mcq_questions';
      const questionIdKey = type === 'PROGRAMMING' ? 'programming_question_id' : 'mcq_question_id';
      return {
        ...segment,
        [questionKey]: segment[questionKey]?.map(q => {
          if (q[questionIdKey] !== questionId) return q;
          return {
            ...q,
            ...updates
          };
        }) || []
      };
    }));
  };
  const saveMarks = async (row, changes) => {
    if (!mounted.current || String(assessment?.id) !== id) throw new Error('Assessment changed');
    const resource = row.type === 'PROGRAMMING' ? 'programming-questions' : 'mcq-questions';
    const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${resource}/${row.segmentId}/${row.questionId}`, {
      method: 'PATCH',
      headers: getAuthHeader(),
      body: JSON.stringify(changes)
    });
    if (!response.ok) throw new Error('Failed to save marks');
  };
  const writeMarks = (row, patch, options) => queueMarks(row, patch, saveMarks, options);
  const commitMarks = (row, changes) => {
    if (mounted.current && Object.keys(changes).length) {
      updateQuestionInState(row.segmentId, row.questionId, row.type, changes);
    }
  };
  const handleToggleOverrideScore = async (row, enabled) => {
    if (bulkBusy[row.segmentId] || toggling[row.key]) return;
    setToggling(prev => ({ ...prev, [row.key]: true }));
    try {
      const action = enabled ? 'Enable' : 'Disable';
      if (!await confirm({
        title: `${action} score override?`,
        message: `${action} the score override for ${row.label}? Saved mark values will be kept.`,
        confirmText: action
      })) return;
      commitMarks(row, await writeMarks(row, { weightage_override: enabled ? 1 : null }));
    } catch {
      if (mounted.current) toast.error(`Could not change override for ${row.label}`);
    } finally {
      if (mounted.current) setToggling(prev => ({ ...prev, [row.key]: false }));
    }
  };
  const handleMarkBlur = async (row, name, invalid) => {
    const key = `${row.key}-${name}`;
    const draftMark = localMarks[key];
    if (!draftMark && !invalid) return;
    try {
      if (invalid) return toast.error('Enter a valid number for marks.');
      const patch = enteredMarks({ [name]: draftMark.value });
      if (Object.keys(patch).length) commitMarks(row, await writeMarks(row, patch));
    } catch {
      if (mounted.current) toast.error(`Could not save ${name} marks for ${row.label}`);
    } finally {
      if (mounted.current) setLocalMarks(prev => {
        if (prev[key] !== draftMark) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };
  const renderMarks = row => {
    const { question, key, segmentId } = row;
    const enabled = overrideEnabled(question);
    const disabled = !!(bulkBusy[segmentId] || toggling[key]);
    const label = question.name || question.question_text || row.label;
    return <>
      <td>
        <Toggle aria-label={`Override score for ${label}`} disabled={disabled} checked={enabled}
          onChange={checked => handleToggleOverrideScore(row, checked)} size="small" />
      </td>
      <td>
        {enabled ? <div className={styles.marksInputs}>
          {markFields.map(([name, title, placeholder]) => {
            const field = `${key}-${name}`;
            return <input key={field} type="number" step="any" disabled={disabled}
              aria-label={`${title} marks for ${label}`} placeholder={placeholder}
              value={localMarks[field]?.value ?? question[`${name}_marks`] ?? ''}
              onChange={event => {
                const value = event.target.value;
                setLocalMarks(prev => ({ ...prev, [field]: { value } }));
              }}
              onBlur={event => handleMarkBlur(row, name, event.target.validity.badInput)}
              className={styles.markInput} />;
          })}
        </div> : <span className={styles.defaultMarks}>{question.default_weightage ?? 1} pts</span>}
      </td>
    </>;
  };
  const handleViewQuestion = (questionId, type) => {
    const returnPath = encodeURIComponent(`/admin/assessments/${id}/edit?tab=segments`);
    window.open(`/admin/questions/list/${questionId}/edit?returnTo=${returnPath}`, '_blank');
  };
  const handleBulkApplyMarks = async segment => {
    const segmentId = segment.id;
    if (bulkBusy[segmentId] || segment.question_source === 'BANK') return;
    const loadedSegment = !Array.isArray(segment.programming_questions) || !Array.isArray(segment.mcq_questions) ? await fetchSegmentDetails(segmentId) : segment;
    if (!loadedSegment) return;
    const rows = [
      ...(loadedSegment.programming_questions || []).map(q => markRow(segmentId, 'PROGRAMMING', q)),
      ...(loadedSegment.mcq_questions || []).map(q => markRow(segmentId, 'MCQ', q))
    ];
    if (!rows.length) return toast.info('No questions in this segment');
    if (rows.some(row => toggling[row.key])) return toast.info('Wait for score overrides to finish saving.');
    setBulkBusy(prev => ({ ...prev, [segmentId]: true }));
    try {
      const patch = enteredMarks(bulkMarks[segmentId]);
      if (!Object.keys(patch).length) return;
      const results = await applyBulkMarks(rows, patch, confirm, writeMarks);
      if (!results || !mounted.current) return;
      const failures = [];
      for (const result of results) {
        if (result.status === 'fulfilled') commitMarks(result.row, result.value);
        else failures.push(result.row.label);
      }
      if (failures.length) {
        toast.error(`Failed to save marks for ${failures.join(', ')}`, { autoClose: false });
        await fetchSegmentDetails(segmentId);
      } else {
        toast.success(`Applied marks to ${rows.length} question(s)`);
        setBulkMarks(prev => ({ ...prev, [segmentId]: {} }));
      }
    } catch (error) {
      if (mounted.current) toast.error(error.message);
    } finally {
      if (mounted.current) setBulkBusy(prev => ({ ...prev, [segmentId]: false }));
    }
  };
  const closeQuestionModal = () => {
    if (pickerBusyRef.current) return;
    questionRead.current?.abort();
    setShowQuestionModal(false);
    setSelectedQuestions({});
    setAvailableQuestions([]);
    setQuestionPage(0);
    setQuestionTotal(0);
    setQuestionError(null);
    setCurrentSegmentForQuestions(null);
  };
  const handleOpenQuestionModal = segmentId => {
    setCurrentSegmentForQuestions(segmentId);
    setSelectedQuestions({});
    setAvailableQuestions([]);
    setQuestionPage(0);
    setQuestionTotal(0);
    setQuestionFilters({ search: '', level: '', questionType: '', questionBank: '' });
    setLoadingQuestions(true);
    setShowQuestionModal(true);
    fetchQuestionBanks();
    fetchLevels();
  };
  const handleAddQuestionsFromModal = async () => {
    if (!currentSegmentForQuestions || !selectedCount || pickerBusyRef.current || !startSegmentWrite()) return;
    pickerBusyRef.current = true;
    setPickerBusy(true);
    const selected = Object.values(selectedQuestions);
    const confirmed = new Set();
    try {
      for (const question of selected) {
        try {
          const resource = question.type === 'Programming' ? 'programming-questions' : 'mcq-questions';
          const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${resource}`, {
            method: 'POST',
            headers: getAuthHeader(),
            body: JSON.stringify({ segment_id: currentSegmentForQuestions, question_id: question.id })
          });
          if (response.ok) confirmed.add(String(question.id));
        } catch (error) {
          console.error('Error adding question:', error);
        }
      }
      const details = await fetchSegmentDetails(currentSegmentForQuestions);
      const membership = new Set([
        ...(details?.programming_questions || []).map(q => String(q.question_id)),
        ...(details?.mcq_questions || []).map(q => String(q.question_id))
      ]);
      selected.forEach(q => { if (membership.has(String(q.id))) confirmed.add(String(q.id)); });
      setSelectedQuestions(Object.fromEntries(selected.filter(q => !confirmed.has(String(q.id))).map(q => [q.id, q])));
      const remaining = selected.length - confirmed.size;
      if (confirmed.size) toast.success(`${confirmed.size} selected question(s) confirmed in segment`);
      if (remaining) toast.error(`${remaining} question(s) could not be confirmed. Retry the remaining selection.`);
      await fetchAssessment();
      if (!remaining) {
        pickerBusyRef.current = false;
        closeQuestionModal();
      }
    } finally {
      pickerBusyRef.current = false;
      setPickerBusy(false);
      finishSegmentWrite();
    }
  };
  const handleRemoveQuestion = async (segmentId, questionId, type) => {
    const ok = await confirm({
      title: 'Remove question',
      message: 'Remove this question from the segment?',
      confirmText: 'Remove'
    });
    if (!ok || !startSegmentWrite()) return;
    try {
      const endpoint = type === 'PROGRAMMING' ? `${apiBaseUrl}/api/assessment/segments/${segmentId}/programming-questions/${questionId}` : `${apiBaseUrl}/api/assessment/segments/${segmentId}/mcq-questions/${questionId}`;
      const response = await fetch(endpoint, {
        method: 'DELETE',
        headers: getAuthHeader()
      });
      if (!response.ok) throw new Error('Failed to remove question');
      toast.success('Question removed!');
      const key = type === 'PROGRAMMING' ? 'programming_questions' : 'mcq_questions';
      const idKey = type === 'PROGRAMMING' ? 'programming_question_id' : 'mcq_question_id';
      segmentReads.current.get(segmentId)?.abort();
      setSegments(prev => prev.map(segment => segment.id === segmentId ? {
        ...segment, [key]: segment[key]?.filter(q => q[idKey] !== questionId)
      } : segment));
      await fetchSegmentDetails(segmentId);
    } catch (error) {
      console.error('Error removing question:', error);
      toast.error('Failed to remove question');
    } finally { finishSegmentWrite(); }
  };
  const fetchSegmentDetails = async segmentId => {
    segmentReads.current.get(segmentId)?.abort();
    const controller = new AbortController();
    segmentReads.current.set(segmentId, controller);
    setSegmentReadStatus(prev => ({ ...prev, [segmentId]: 'loading' }));
    try {
      const response = await fetch(`${apiBaseUrl}/api/assessment/segments/${segmentId}`, {
        headers: getAuthHeader(), signal: controller.signal
      });
      if (!response.ok) throw new Error('Unable to load segment questions');
      const data = await response.json();
      if (!Array.isArray(data.programming_questions) || !Array.isArray(data.mcq_questions)) throw new Error('Invalid segment questions');
      if (controller.signal.aborted || !mounted.current) return null;
      setSegments(prev => prev.map(s => s.id === segmentId ? { ...s, ...data } : s));
      setSegmentReadStatus(prev => ({ ...prev, [segmentId]: 'ready' }));
      return data;
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) setSegmentReadStatus(prev => ({ ...prev, [segmentId]: 'error' }));
      return null;
    }
  };
  const toggleSegmentExpand = segmentId => {
    if (expandedSegment === segmentId) setExpandedSegment(null);
    else {
      setExpandedSegment(segmentId);
      fetchSegmentDetails(segmentId);
    }
  };
  const formatDuration = seconds => {
    seconds = Math.max(0, Number(seconds) || 0);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes} min`;
  };
  if (loading) {
    return <PageContent className={styles.assessmentEditPage} view="AssessmentEdit">
        <div className={styles.loadingState}>
          <div className={styles.spinner}></div>
          <p>Loading assessment...</p>
        </div>
      </PageContent>;
  }
  if (!assessment) {
    return <PageContent className={styles.assessmentEditPage} view="AssessmentEdit" backAction={<Button variant="secondary" onClick={() => navigate('/admin/assessments/management')}>Back to List</Button>}>
        <div className={styles.errorState}>
          <h3>Assessment not found</h3>

        </div>
      </PageContent>;
  }
  return <PageContent className={styles.assessmentEditPage} view="AssessmentEdit" title={assessment.title} backAction={<ActionButton variant="secondary" className={styles.backBtn} disabled={detailsBusy} onClick={() => requestAction(() => navigate('/admin/assessments/management'))}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </ActionButton>}>
      <Toolbar className="cz-context-bar"><div className={styles.headerLeft}><div><span className={styles.assessmentId}>{assessment.unique_id}</span><span className={`${styles.statusBadge} ${styles[assessment.status.toLowerCase()]}`}>{assessment.status}</span></div></div><div className={styles.headerActions}><Button variant="outline" disabled={detailsBusy} onClick={() => requestAction(() => navigate(`/admin/assessments/${id}/configurations`))}>
            Configurations
          </Button><Button variant="outline" disabled={detailsBusy} onClick={() => requestAction(handleDuplicateAssessment)}>
            Duplicate
          </Button>{assessment.status === 'PUBLISHED' && <Button variant="outline" disabled={detailsBusy} onClick={() => requestAction(handleArchiveAssessment)}>
              Archive
            </Button>}{assessment.status === 'DRAFT' && <Button variant="primary" onClick={() => requestAction(() => setShowPublishConfirm(true))} disabled={publishDisabled} title={publishIssue || undefined}>
              Publish
            </Button>}<Button variant="danger" disabled={detailsBusy} onClick={() => requestAction(handleDeleteAssessment)}>
            Delete
          </Button></div></Toolbar>

      <nav className={styles.tabs} aria-label="Assessment editing areas">
        <button className={`${styles.tab} ${activeTab === 'details' ? styles.active : ''}`} aria-pressed={activeTab === 'details'} onClick={() => setActiveTab('details')}>
          Details
        </button>
        <button className={`${styles.tab} ${activeTab === 'segments' ? styles.active : ''}`} aria-pressed={activeTab === 'segments'} onClick={() => setActiveTab('segments')}>
          Segments ({segments.length})
        </button>
      </nav>

      {activeTab === 'details' && <div className={`${styles.tabContent} assessment-edit-details`}>
          <section className={styles.detailsForm} aria-labelledby="assessment-details-heading">
            <h2 id="assessment-details-heading">Assessment details</h2>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="assessment-title">Assessment Title</label>
              <input id="assessment-title" type="text" disabled={detailsBusy} value={formData.title} onChange={e => editDetail('title', e.target.value)} placeholder="Enter assessment title" />
            </FieldGroup>

            <FieldGroup className={styles.formGroup}>
              <label htmlFor="assessment-description">Description</label>
              <textarea id="assessment-description" disabled={detailsBusy} value={formData.description} onChange={e => editDetail('description', e.target.value)} placeholder="Enter assessment description" rows="4" />
            </FieldGroup>

            <FieldRow className={styles.formRow}>
              <FieldGroup className={styles.formGroup}>
                <label htmlFor="assessment-institution">Institution</label>
                {ownInstitution !== null ? <input id="assessment-institution" aria-label="Institution" readOnly value={ownInstitution} /> : <select id="assessment-institution" disabled={detailsBusy} value={formData.institution_id} onChange={e => editDetail('institution_id', e.target.value)}>
                  <option value="">Select Institution</option>
                  {institutions.map(inst => <option key={inst.id} value={inst.id}>{inst.name}</option>)}
                </select>}
              </FieldGroup>
            </FieldRow>

            <div className={styles.formActions}>
              <Button variant="primary" disabled={detailsBusy} onClick={handleSaveDetails}>Save Changes</Button>
            </div>
          </section>

          <aside className={styles.statsGrid} aria-label="Assessment summary">
            <div className={styles.statCard}>
              <span className={styles.statValue}>{segments.length}</span>
              <span className={styles.statLabel}>Segments</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{formatDuration(assessment.total_duration)}</span>
              <span className={styles.statLabel}>Total Duration</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{assessment.statistics?.total_configs || 0}</span>
              <span className={styles.statLabel}>Configurations</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{assessment.statistics?.total_users || 0}</span>
              <span className={styles.statLabel}>Total Users</span>
            </div>
          </aside>
        </div>}

      {activeTab === 'segments' && <div className={styles.tabContent}>
          <div className={styles.segmentsHeader}>
            <h2>Assessment Segments</h2>
            <Button variant="primary" disabled={segmentBusy} onClick={handleAddSegment}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Add Segment
            </Button>
          </div>

          {segments.length === 0 ? <div className={styles.emptySegments}>
              <p>No segments added yet. Add segments to build your assessment structure.</p>
              <Button variant="primary" disabled={segmentBusy} onClick={handleAddSegment}>Add First Segment</Button>
            </div> : <div className={styles.segmentsList}>
              {segments.map((segment, index) => <div key={segment.id} className={`${styles.segmentCard} ${expandedSegment === segment.id ? styles.expanded : ''}`}>
                  <div className={styles.segmentHeader} onClick={() => toggleSegmentExpand(segment.id)}>
                    <div className={styles.segmentOrder}>{index + 1}</div>
                    <div className={styles.segmentInfo}>
                      <div className={styles.segmentTitleRow}>
                        <h3><button type="button" className="cz-disclosure-title" aria-expanded={expandedSegment === segment.id} onClick={event => { event.stopPropagation(); toggleSegmentExpand(segment.id) }}>{segment.name}</button></h3>
                        {}
                        {segment.question_source !== 'BANK' && <div className={styles.bulkMarksSection} onClick={e => e.stopPropagation()}>
                          <span className={styles.bulkMarksLabel}>Bulk:</span>
                          <div className={styles.bulkMarksInputs}>
                            {markFields.map(([name, title, placeholder]) => <input key={name} type="number" step="any"
                              disabled={!!bulkBusy[segment.id]} placeholder={placeholder}
                              title={`${title} marks`} aria-label={`Bulk ${name} marks for ${segment.name}`}
                              value={bulkMarks[segment.id]?.[name] ?? ''}
                              onChange={event => {
                                const value = event.target.value;
                                setBulkMarks(prev => ({ ...prev, [segment.id]: { ...prev[segment.id], [name]: value } }));
                              }} className={styles.bulkMarkInput} />)}
                          </div>
                          <Button variant="secondary" size="small" onClick={() => handleBulkApplyMarks(segment)}
                            disabled={bulkBusy[segment.id] || !markFields.some(([name]) => bulkMarks[segment.id]?.[name])}
                            className={styles.applyToAllBtn}>
                            Apply to All
                          </Button>
                        </div>}
                      </div>
                      <div className={styles.segmentMeta}>
                        <span>{formatDuration(segment.segment_duration)}</span>
                        <span>•</span>
                        <span>{segment.programming_questions?.length ?? segment.programming_question_count ?? 0} coding</span>
                        <span>•</span>
                        <span>{segment.mcq_questions?.length ?? segment.mcq_question_count ?? 0} MCQ</span>
                      </div>
                    </div>
                    <div className={styles.segmentActions} onClick={e => e.stopPropagation()}>
                      <ActionButton variant="secondary" className={styles.actionBtn} onClick={() => handleReorderSegment(segment.id, 'up')} disabled={segmentBusy || index === 0} title="Move Up">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <path d="M18 15l-6-6-6 6" />
                        </svg>
                      </ActionButton>
                      <ActionButton variant="secondary" className={styles.actionBtn} onClick={() => handleReorderSegment(segment.id, 'down')} disabled={segmentBusy || index === segments.length - 1} title="Move Down">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </ActionButton>
                      <ActionButton variant="secondary" className={styles.actionBtn} disabled={segmentBusy} onClick={() => handleEditSegment(segment)} title="Edit">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </ActionButton>
                      <ActionButton variant="danger" className={`${styles.actionBtn} ${styles.delete}`} disabled={segmentBusy} onClick={() => handleDeleteSegment(segment.id)} title="Delete">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </ActionButton>
                    </div>
                    <div className={styles.expandIcon}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </div>
                  </div>

                  {expandedSegment === segment.id && <div className={styles.segmentContent}>
                      {segmentReadStatus[segment.id] === 'loading' && <p role="status">Loading segment questions…</p>}
                      {segmentReadStatus[segment.id] === 'error' && <p role="alert">Could not refresh segment questions. <Button onClick={() => fetchSegmentDetails(segment.id)}>Retry</Button></p>}
                      {segment.description && <p className={styles.segmentDescription}>{segment.description}</p>}

                      <div className={styles.segmentSettings}>
                        <span className={`${styles.settingBadge} ${segment.allow_back_navigation ? styles.enabled : styles.disabled}`}>
                          {segment.allow_back_navigation ? '✓' : '✗'} Back Navigation
                        </span>
                        <span className={`${styles.settingBadge} ${styles.enabled}`}>
                          {segment.question_source === 'BANK' ? 'Source: Question Bank' : 'Source: Question Pool'}
                        </span>
                      </div>

                      {}
                      {segment.question_source === 'BANK' ? <div className={styles.questionsSection}>
                          <p className={styles.noQuestions}>
                            This segment pulls questions from a question bank. Configure how many to fetch (and the difficulty mix) in the assessment's Configurations &rarr; Questions step. No need to add questions here.
                          </p>
                        </div> : <div className={styles.questionsSection}>
                        <div className={styles.questionsHeader}>
                          <h5>Questions ({(segment.programming_questions?.length || 0) + (segment.mcq_questions?.length || 0)})</h5>
                          <Button variant="primary" size="small" disabled={segmentBusy} onClick={() => handleOpenQuestionModal(segment.id)}>
                            + Add Question
                          </Button>
                        </div>

                        {}
                        {(segment.programming_questions?.length || 0) + (segment.mcq_questions?.length || 0) > 0 ? <div className={styles.questionsTableWrapper}>
                            <Table aria-label="Assessment questions" stickyActions className={styles.segmentQuestionsTable}>
                              <thead>
                                <tr>
                                  <th style={{
                        width: '50px'
                      }}>#</th>
                                  <th style={{
                        width: '80px'
                      }}>ID</th>
                                  <th>Question</th>
                                  <th style={{
                        width: '100px'
                      }}>Type</th>
                                  <th style={{
                        width: '100px'
                      }}>Level</th>
                                  <th style={{
                        width: '120px'
                      }}>Override Score</th>
                                  <th style={{
                        width: '200px'
                      }}>Marks (+ve / -ve / Neutral)</th>
                                  <th style={{
                        width: '100px'
                      }}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {segment.programming_questions?.map((q, qi) => {
                      const questionIndex = qi + 1;
                      return <tr key={`prog-${q.id}`}>
                                      <td>{questionIndex}</td>
                                      <td><code>#{q.programming_question_id}</code></td>
                                      <td className={styles.questionTitleCell}>{q.name || 'N/A'}</td>
                                      <td><span className={styles.questionTypeBadge}>{getQuestionType(q) || 'Programming'}</span></td>
                                      <td><span className={`${styles.levelBadge} ${styles[(q.level_name || 'easy').toLowerCase()]}`}>{q.level_name || 'Unclassified'}</span></td>
                                      {renderMarks(markRow(segment.id, 'PROGRAMMING', q))}
                                      <td>
                                        <div className={styles.questionActions}>
                                          <ActionButton variant="secondary" className={styles.actionIconBtn} onClick={() => handleViewQuestion(q.programming_question_id, 'PROGRAMMING')} title="Edit question in new tab">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                              <circle cx="12" cy="12" r="3" />
                                            </svg>
                                          </ActionButton>
                                          <ActionButton variant="danger" className={`${styles.actionIconBtn} ${styles.deleteBtn}`} disabled={segmentBusy} onClick={() => handleRemoveQuestion(segment.id, q.programming_question_id, 'PROGRAMMING')} title="Remove from segment">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                                              <polyline points="3 6 5 6 21 6" />
                                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                            </svg>
                                          </ActionButton>
                                        </div>
                                      </td>
                                    </tr>;
                    })}
                                {segment.mcq_questions?.map((q, qi) => {
                      const questionIndex = (segment.programming_questions?.length || 0) + qi + 1;
                      return <tr key={`mcq-${q.id}`}>
                                      <td>{questionIndex}</td>
                                      <td><code>#{q.mcq_question_id}</code></td>
                                      <td className={styles.questionTitleCell}>{q.name || q.question_text || 'N/A'}</td>
                                      <td><span className={styles.questionTypeBadge}>{getQuestionType(q) || (q.is_multiselect || q.allow_multiple_answers ? 'Multiselect' : 'MCQ')}</span></td>
                                      <td><span className={`${styles.levelBadge} ${styles[(q.level_name || 'easy').toLowerCase()]}`}>{q.level_name || 'Unclassified'}</span></td>
                                      {renderMarks(markRow(segment.id, 'MCQ', q))}
                                      <td>
                                        <div className={styles.questionActions}>
                                          <ActionButton variant="secondary" className={styles.actionIconBtn} onClick={() => handleViewQuestion(q.mcq_question_id, 'MCQ')} title="Edit question in new tab">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                              <circle cx="12" cy="12" r="3" />
                                            </svg>
                                          </ActionButton>
                                          <ActionButton variant="danger" className={`${styles.actionIconBtn} ${styles.deleteBtn}`} disabled={segmentBusy} onClick={() => handleRemoveQuestion(segment.id, q.mcq_question_id, 'MCQ')} title="Remove from segment">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                                              <polyline points="3 6 5 6 21 6" />
                                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                            </svg>
                                          </ActionButton>
                                        </div>
                                      </td>
                                    </tr>;
                    })}
                              </tbody>
                            </Table>
                          </div> : <p className={styles.noQuestions}>No questions added yet. Click "Add Question" to get started.</p>}
                      </div>}
                    </div>}
                </div>)}
            </div>}

          {}
          {assessment?.status === 'DRAFT' && <div className={styles.publishSection}>
              <div className={styles.publishInfo}>
                <h4>Ready to Publish?</h4>
                <p>{publishIssue || "Once published, the assessment will be available to users."}</p>
              </div>
              <Button variant="primary" size="large" onClick={() => requestAction(() => setShowPublishConfirm(true))} disabled={publishDisabled} title={publishIssue || undefined} className={styles.publishBtn}>
                {publishing ? <>
                    <svg className={styles.spinner} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                    </svg>
                    Publishing...
                  </> : <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Publish Assessment
                  </>}
              </Button>
            </div>}
        </div>}

      {}
      {<DialogLayer open={Boolean(showQuestionModal)} className={styles.fullPageModal} busy={pickerBusy} onClose={closeQuestionModal}>{Boolean(showQuestionModal) ? <>
          <DialogSurface className={styles.fullPageModalContent}>
            <div className={styles.fullPageModalHeader}>
              <h2>Add Questions to Segment</h2>
              <ActionButton variant="secondary" className={styles.closeBtn} aria-label="Close question picker" disabled={pickerBusy} onClick={closeQuestionModal}>                ×
              </ActionButton>
            </div>

            <div className={styles.fullPageModalBody} aria-busy={loadingQuestions}>
              {}
              <div className={styles.questionModalFilters}>
                <div className={styles.filterRow}>
                  <FieldGroup className={styles.filterItem}>
                    <label htmlFor="picker-type">Question Type</label>
                    <select id="picker-type" value={questionFilters.questionType || ''} disabled={pickerBusy} onChange={e => updateQuestionFilter('questionType', e.target.value)}>
                      <option value="">All Types</option>
                      {questionTypes?.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
                    </select>
                  </FieldGroup>
                  <FieldGroup className={styles.filterItem}>
                    <label htmlFor="picker-bank">Question Bank</label>{bankError && <span role="alert">{bankError} <Button onClick={fetchQuestionBanks}>Retry</Button></span>}
                    <select id="picker-bank" value={questionFilters.questionBank || ''} disabled={pickerBusy} onChange={e => updateQuestionFilter('questionBank', e.target.value)}>
                      <option value="">All Banks</option>
                      {questionBanks.map(bank => <option key={bank.id} value={bank.id}>
                          {bank.name} ({bank.question_count || 0})
                        </option>)}
                    </select>
                  </FieldGroup>
                  <FieldGroup className={styles.filterItem}>
                    <label htmlFor="picker-level">Level</label>{levelError && <span role="alert">{levelError} <Button onClick={fetchLevels}>Retry</Button></span>}
                    <select id="picker-level" value={questionFilters.level || ''} disabled={pickerBusy} onChange={e => updateQuestionFilter('level', e.target.value)}>
                      <option value="">All Levels</option>
                      {levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
                    </select>
                  </FieldGroup>
                  <FieldGroup className={`${styles.filterItem} ${styles.search}`}>
                    <label htmlFor="picker-search">Search</label>
                    <input id="picker-search" type="text" placeholder="Search by ID, title, tags..." value={questionFilters.search || ''} disabled={pickerBusy} onChange={e => updateQuestionFilter('search', e.target.value)} />
                  </FieldGroup>
                </div>
              </div>

              {}
              {loadingQuestions ? <div className={styles.loadingState}>
                  <div className={styles.spinner}></div>
                  <p>Loading questions...</p>
                </div> : questionError ? <div role="alert">{questionError} <Button variant="secondary" onClick={() => setQuestionRetry(value => value + 1)}>Retry</Button></div> : availableQuestions.length === 0 ? <div className={styles.emptyState}>
                  <p>No questions found. Try adjusting your filters.</p>
                </div> : <>
                  <div className={styles.questionsTableContainer}>
                    <Table aria-label="Assessment questions" className={styles.questionsTable}>
                      <thead>
                        <tr>
                          <th style={{
                      width: '40px'
                    }}>
                            <input type="checkbox" checked={areAllVisibleSelected} onChange={toggleSelectAllQuestions} onClick={e => e.stopPropagation()} disabled={pickerBusy || !visibleSelectable.length} title="Select all addable questions on this page" aria-label="Select all addable questions on this page" />
                          </th>
                          <th style={{
                      width: '70px'
                    }}>ID</th>
                          <th>Question</th>
                          <th style={{
                      width: '100px'
                    }}>Type</th>
                          <th style={{
                      width: '100px'
                    }}>Level</th>
                          <th>Tags</th>
                          <th style={{
                      width: '60px'
                    }}>Pts</th>
                        </tr>
                      </thead>
                      <tbody>
                        {availableQuestions.map(q => <tr key={q.id} className={Boolean(selectedQuestions[q.id]) ? styles.selected : ''} onClick={() => toggleQuestionSelection(q)}>
                            <td>
                              <input type="checkbox" aria-label={`Select ${q.name || q.title || 'question ' + q.id}`} disabled={pickerBusy || !isSelectable(q)} checked={Boolean(selectedQuestions[q.id])} onChange={() => toggleQuestionSelection(q)} onClick={e => e.stopPropagation()} />
                            </td>
                            <td><code>#{q.id}</code></td>
                            <td className={styles.titleCell}>
                              <span className={styles.qTitle}>{q.name || q.question_text || 'N/A'}</span>
                            </td>
                            <td>
                              <span className={styles.questionTypeBadge}>
                                {getQuestionType(q)}{existingIds.has(String(q.id)) ? " (already added)" : !isSelectable(q) ? " (unsupported)" : ""}
                              </span>
                            </td>
                            <td>
                              <span className={`${styles.levelBadge} ${styles[(q.level_name || 'easy').toLowerCase()]}`}>
                                {q.level_name || 'Unclassified'}
                              </span>
                            </td>
                            <td className={styles.tagsCell}>
                              {q.tags?.slice(0, 3).map((tag, i) => <span key={i} className={styles.tag}>{tag.name || tag}</span>)}
                              {q.tags?.length > 3 && <span className={`${styles.tag} ${styles.more}`}>+{q.tags.length - 3}</span>}
                            </td>
                            <td>{q.points ?? q.weightage ?? 1}</td>
                          </tr>)}
                      </tbody>
                    </Table>
                  </div>
                </>}
            </div>
            <footer className={`${styles.modalActions} assessment-picker-footer`}>
              <div className="assessment-picker-paging">
                <span>{questionTotal} results · Page {questionPage + 1} of {Math.max(1, Math.ceil(questionTotal / pageSize))}</span>
                <Button variant="secondary" disabled={pickerBusy || loadingQuestions || questionPage === 0} onClick={() => setQuestionPage(page => page - 1)}>Previous</Button>
                <Button variant="secondary" disabled={pickerBusy || loadingQuestions || (questionPage + 1) * pageSize >= questionTotal} onClick={() => setQuestionPage(page => page + 1)}>Next</Button>
              </div>
              <div className="assessment-picker-selection">
                <span className={styles.selectionCount} role="status">{selectedCount} selected</span>
                <div className={styles.actionButtons}>
                  <Button variant="secondary" disabled={pickerBusy} onClick={closeQuestionModal}>Cancel</Button>
                  <Button variant="primary" onClick={handleAddQuestionsFromModal} disabled={!selectedCount || pickerBusy}>
                    {pickerBusy ? 'Adding…' : `Add ${selectedCount} Question${selectedCount !== 1 ? 's' : ''}`}
                  </Button>
                </div>
              </div>
            </footer>
          </DialogSurface>
        </> : null}</DialogLayer>}

      {}
      {<DialogLayer open={Boolean(showSegmentModal)} className={styles.modalOverlay} busy={segmentBusy} onClose={() => { if (!segmentWrite.current) setShowSegmentModal(false); }}>{Boolean(showSegmentModal) ? <>
          <DialogSurface className={styles.modalContent} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>{editingSegment ? 'Edit Segment' : 'Add Segment'}</h2>
              <ActionButton variant="secondary" className={styles.closeBtn} disabled={segmentBusy} onClick={() => { if (!segmentWrite.current) setShowSegmentModal(false); }}>×</ActionButton>
            </div>

            <fieldset disabled={segmentBusy} className={styles.modalBody}>
              <FieldGroup className={styles.formGroup}>
                <label htmlFor="segment-name">Segment Name <span className={styles.required}>*</span></label>
                <input id="segment-name" type="text" value={segmentForm.name} onChange={e => setSegmentForm({
              ...segmentForm,
              name: e.target.value
            })} placeholder="e.g., Technical Round, Aptitude Test" />
              </FieldGroup>

              <FieldGroup className={styles.formGroup}>
                <label htmlFor="segment-description">Description</label>
                <textarea id="segment-description" value={segmentForm.description} onChange={e => setSegmentForm({
              ...segmentForm,
              description: e.target.value
            })} placeholder="Describe what this segment covers" rows="3" />
              </FieldGroup>

              <FieldGroup className={styles.formGroup}>
                <label htmlFor="segment-duration">Duration (minutes)</label>
                <input id="segment-duration" type="number" value={segmentForm.segment_duration === null ? "" : segmentForm.segment_duration / 60} onChange={e => setSegmentForm({
              ...segmentForm,
              segment_duration: e.target.value === "" ? null : Number(e.target.value) * 60
            })} min="1" step="1" />
                <span className={styles.helpText}>Used when the configuration's timing mode is segment-wise</span>
              </FieldGroup>

              {showProgrammingLanguageRestriction && <FieldGroup className={styles.formGroup}>
                  <Dropdown label="Programming Language Restriction (optional)" options={languages} value={segmentForm.allowed_language_ids} onChange={value => setSegmentForm({
              ...segmentForm,
              allowed_language_ids: value || []
            })} placeholder="All languages allowed (no restriction)" multiple searchable />
                  <span className={styles.helpText}>
                    Limit which languages candidates can use for coding questions in this segment. Leave empty to allow all languages configured on each question.
                  </span>
                </FieldGroup>}

              <FieldGroup className={styles.formGroup}>
                <span id="segment-source-label">Question Source</span>
                <div role="group" aria-labelledby="segment-source-label" className={styles.sourceOptions}>
                  <label className={styles.sourceOption}>
                    <input type="radio" name="question_source" value="POOL" checked={segmentForm.question_source === 'POOL'} onChange={() => setSegmentForm({
                  ...segmentForm,
                  question_source: 'POOL',
                  question_bank_id: '',
                  allowed_language_ids: []
                })} />
                    <span>
                      <strong>Create New Question Pool</strong>
                      <small>Add specific questions to this segment; random fetch (if enabled) draws from them</small>
                    </span>
                  </label>
                  <label className={styles.sourceOption}>
                    <input type="radio" name="question_source" value="BANK" checked={segmentForm.question_source === 'BANK'} onChange={() => setSegmentForm({
                  ...segmentForm,
                  question_source: 'BANK',
                  allowed_language_ids: []
                })} />
                    <span>
                      <strong>From Question Bank</strong>
                      <small>Random fetch draws from the selected bank; no need to add questions here</small>
                    </span>
                  </label>
                </div>
              </FieldGroup>

              {segmentForm.question_source === 'BANK' && <FieldGroup className={styles.formGroup}>
                  <label htmlFor="segment-bank">Question Bank <span className={styles.required}>*</span></label>{bankError && <span role="alert">{bankError} <Button onClick={fetchQuestionBanks}>Retry</Button></span>}
                  <select id="segment-bank" value={segmentForm.question_bank_id || ''} onChange={e => setSegmentForm({
              ...segmentForm,
              question_bank_id: e.target.value,
              allowed_language_ids: []
            })}>
                    <option value="">Select a question bank</option>
                    {questionBanks.map(bank => <option key={bank.id} value={bank.id}>
                        {bank.name}{bank.question_count != null ? ` (${bank.question_count})` : ''}
                      </option>)}
                  </select>
                </FieldGroup>}

              <FieldGroup className={`${styles.formGroup} ${styles.checkboxGroup}`}>
                <label>
                  <input type="checkbox" checked={segmentForm.allow_back_navigation} onChange={e => setSegmentForm({
                ...segmentForm,
                allow_back_navigation: e.target.checked
              })} />
                  Allow Back Navigation
                </label>
                <span className={styles.helpText}>Users can go back to previous questions</span>
              </FieldGroup>
            </fieldset>

            <div className={styles.modalFooter}>
              <Button variant="secondary" disabled={segmentBusy} onClick={() => { if (!segmentWrite.current) setShowSegmentModal(false); }}>Cancel</Button>
              <Button variant="primary" disabled={segmentBusy} onClick={handleSaveSegment}>
                {editingSegment ? 'Update Segment' : 'Add Segment'}
              </Button>
            </div>
          </DialogSurface>
        </> : null}</DialogLayer>}

      {}
      <ConfirmModal isOpen={showPublishConfirm} onClose={() => setShowPublishConfirm(false)} onConfirm={handlePublishAssessment} title="Publish Assessment" message="Are you sure you want to publish this assessment? Once published, it will be available to users." confirmText="Publish" cancelText="Cancel" disabled={publishDisabled} />

      <DialogLayer open={Boolean(pendingAction)} busy={detailsBusy} className={styles.modalOverlay} onClose={() => setPendingAction(null)}>
        <DialogSurface className={styles.modalContent}>
          <h2>Unsaved assessment details</h2>
          <p>Save your changes before continuing, or discard them and use the last saved details.</p>
          <div className={styles.formActions}>
            <Button variant="secondary" disabled={detailsBusy} onClick={() => setPendingAction(null)}>Cancel</Button>
            <Button variant="danger" disabled={detailsBusy} onClick={() => continueAction(false)}>Discard changes</Button>
            <Button variant="primary" disabled={detailsBusy} onClick={() => continueAction(true)}>Save and continue</Button>
          </div>
        </DialogSurface>
      </DialogLayer>
      <ConfirmDialog />

    </PageContent>;
}
export default AssessmentEdit;
