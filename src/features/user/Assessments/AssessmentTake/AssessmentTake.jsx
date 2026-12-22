import safeHtml from '../../../../utils/safeHtml'
import useExclusiveAction from '../../../../hooks/useExclusiveAction';
import { Dialog } from '../../../../design/Dialog';
import useMediaQuery from '../../../../hooks/useMediaQuery';
import ResizeHandle from '../../../../design/ResizeHandle';
import AssessmentDialogs from '../../../../design/AssessmentDialogs';
import '../assessmentPresentation.css';
import { PageContent, ActionButton, Toolbar } from "../../../../design/Primitives";
import { createViewStyles } from "../../../../design/viewStyles";
const styles = createViewStyles("AssessmentTake");
import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useApi } from '../../../../contexts/ApiContext';
import { toast } from 'react-toastify';
import Button from '../../../../components/Button/Button';
import CodeEditor from '../../../CodeEditor/CodeEditor';
import { useAssessmentClipboardGuard } from "../../../../hooks/useAssessmentClipboardGuard.js";
import { createAttemptWrites } from './attemptWrites.js';
import { loadAssessmentDraft, saveAssessmentDraft } from "../../../../utils/assessmentDraftStorage.js";
import { LANGUAGE_KEY_MAP } from "../../../../constants/constants.js";
const isConfigFlagEnabled = (value, defaultEnabled = true) => {
  if (value === undefined || value === null) return defaultEnabled;
  return value === true || value === 1 || value === '1';
};
const getQuestionAnswerValue = (answers, questionId) => {
  const raw = answers?.[questionId];
  if (raw == null || raw === '') return null;
  if (typeof raw === 'object' && raw.question_type === 'MCQ') {
    return raw.selected_options;
  }
  if (typeof raw === 'object' && raw.question_type === 'PROGRAMMING') {
    return raw.code;
  }
  return raw;
};
const normalizeSegmentAnswers = (savedAnswers, questionList) => {
  const map = {};
  if (!questionList?.length) return map;
  for (const q of questionList) {
    const qid = q.id;
    const raw = savedAnswers?.[qid] ?? savedAnswers?.[q.mcq_question_id] ?? savedAnswers?.[q.programming_question_id] ?? savedAnswers?.[q.question_id];
    if (raw == null) continue;
    if (typeof raw === 'object' && raw.question_type === 'MCQ') {
      if (raw.selected_options != null) {
        const opts = Array.isArray(raw.selected_options) ? raw.selected_options : [raw.selected_options];
        map[qid] = opts.map(id => {
          const n = Number(id);
          return Number.isNaN(n) ? id : n;
        });
      }
    } else if (typeof raw === 'object' && raw.question_type === 'PROGRAMMING') {
      if (raw.code != null) map[qid] = raw.code;
      if (raw.language) map[`${qid}_lang`] = raw.language;
    } else {
      map[qid] = raw;
    }
  }
  return map;
};
const mergeSegmentAnswers = (mappingId, savedAnswers, questionList, segmentId, cacheRef) => {
  const fromServer = normalizeSegmentAnswers(savedAnswers, questionList);
  for (const q of questionList) {
    if ((q.question_type || q.type) !== 'PROGRAMMING') continue;
    const draft = loadAssessmentDraft(mappingId, q.id);
    if (!draft) continue;
    fromServer[q.id] = draft.code;
    if (draft.language) fromServer[`${q.id}_lang`] = draft.language;
  }
  const cached = segmentId ? cacheRef.current[segmentId] || {} : {};
  return {
    ...fromServer,
    ...cached
  };
};
const isQuestionAnswered = (answers, question) => {
  const val = getQuestionAnswerValue(answers, question.id);
  if (val == null || val === '') return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'string') return val.trim().length > 0;
  return !!val;
};
function AssessmentTake() {
  const {
    mappingId
  } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    apiBaseUrl,
    ensureAccessToken
  } = useApi();
  const searchParams = new URLSearchParams(location.search);
  const isSecureWindow = searchParams.get('secure') === 'true' || location.pathname.startsWith('/secure/');
  const [assessmentData, setAssessmentData] = useState(null);
  const [testEntered, setTestEntered] = useState(false);
  const [runExclusive, navigationPending] = useExclusiveAction();
  const switchCountRef = useRef(0);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [segmentTimeRemaining, setSegmentTimeRemaining] = useState(0);
  const [totalTimeWorked, setTotalTimeWorked] = useState(0);
  const timerRef = useRef(null);
  const progressSaveRef = useRef(null);
  const segmentAnswersCacheRef = useRef({});
  const gradedAnswersRef = useRef(new Map());
  const initialLoadRef = useRef(true);
  const hasFetchedRef = useRef(false);
  const navigateRef = useRef(navigate);
  const [writes] = useState(createAttemptWrites);
  const [forcedReason, setForcedReason] = useState('');
  const [submissionFailed, setSubmissionFailed] = useState(false);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);
  const PROGRESS_SAVE_INTERVAL = 10;
  const [showQuestionNav, setShowQuestionNav] = useState(false);
  const compactQuestionNav = useMediaQuery('(max-width: 1200px)');
  const [problemWidth, setProblemWidth] = useState(34);
  const problemContainerRef = useRef(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showSegmentEndModal, setShowSegmentEndModal] = useState(false);
  const [showSegmentSubmitModal, setShowSegmentSubmitModal] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showCloseWarning, setShowCloseWarning] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [proctoringWarning, setProctoringWarning] = useState(null);
  const [showFullscreenExitModal, setShowFullscreenExitModal] = useState(false);
  const [pendingFullscreenExit, setPendingFullscreenExit] = useState(false);
  const [showFullscreenRequiredModal, setShowFullscreenRequiredModal] = useState(false);
  const [showTabSwitchModal, setShowTabSwitchModal] = useState(false);
  const [tabSwitchCountdown, setTabSwitchCountdown] = useState(5);
  const [isTabLimitExceeded, setIsTabLimitExceeded] = useState(false);
  const countdownTimerRef = useRef(null);
  const exitingRef = useRef(false);
  const segmentTimeoutFiredRef = useRef(false);
  const autoSubmitFiredRef = useRef(false);
  const timeoutActionsRef = useRef({});
  const questionEnterTsRef = useRef(null);
  const pendingQuestionMsRef = useRef({});
  const accumulateQuestionTime = questionId => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (questionEnterTsRef.current != null && questionId != null) {
      const delta = now - questionEnterTsRef.current;
      if (delta > 0) {
        pendingQuestionMsRef.current[questionId] = (pendingQuestionMsRef.current[questionId] || 0) + delta;
      }
    }
    questionEnterTsRef.current = now;
  };
  const consumeQuestionTime = questionId => {
    const ms = Math.round(pendingQuestionMsRef.current[questionId] || 0);
    pendingQuestionMsRef.current[questionId] = 0;
    return ms;
  };
  const ensureAccessTokenRef = useRef(ensureAccessToken);
  ensureAccessTokenRef.current = ensureAccessToken;
  const getAuthHeader = useCallback(async () => {
    const token = await ensureAccessTokenRef.current();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  }, []);
  const authFetch = useCallback(async (url, options = {}) => {
    const send = async () => fetch(url, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(30000),
      headers: {
        ...(options.headers || {}),
        ...(await getAuthHeader())
      }
    });
    let response = await send();
    if (response.status === 401) {
      await ensureAccessTokenRef.current({ force: true });
      response = await send();
    }
    return response;
  }, [getAuthHeader]);
  const fetchAssessmentData = useCallback(async () => {
    if (!apiBaseUrl || !mappingId) return;
    if (hasFetchedRef.current) return;
    const showLoading = initialLoadRef.current;
    try {
      if (showLoading) setLoading(true);
      const response = await authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/take`, {
        headers: await getAuthHeader()
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          error: 'Failed to fetch assessment'
        }));
        console.error('Error response:', errorData);
        throw new Error(errorData.error || 'Failed to fetch assessment');
      }
      const data = await response.json();
      if (data.auto_submitted) {
        toast.info(data.message || 'Assessment time expired and was submitted automatically.');
        navigateRef.current(`/user/assessments/${mappingId}/results`);
        return;
      }
      const loadedQuestions = data.questions || [];
      if (loadedQuestions.length === 0) {
        throw new Error('No questions available for this segment. Please contact your administrator.');
      }
      const safeQuestionIndex = loadedQuestions.length > 0 ? Math.min(Math.max(0, data.current_question_index || 0), loadedQuestions.length - 1) : 0;
      setAssessmentData(data);
      setQuestions(loadedQuestions);
      setTimeRemaining(data.time_remaining ?? data.total_duration);
      setSegmentTimeRemaining(data.segment_time_remaining ?? data.current_segment?.time_remaining ?? data.segments?.[0]?.segment_duration ?? 0);
      setCurrentSegmentIndex(data.current_segment_index || 0);
      setCurrentQuestionIndex(safeQuestionIndex);
      setTotalTimeWorked(data.total_time_worked || 0);
      if (data.tab_switch_count > 0) {
        setTabSwitchCount(data.tab_switch_count);
        switchCountRef.current = data.tab_switch_count;
      }
      const initialSegmentId = data.segments?.[data.current_segment_index || 0]?.id;
      setAnswers(mergeSegmentAnswers(mappingId, data.saved_answers, loadedQuestions, initialSegmentId, segmentAnswersCacheRef));
      segmentTimeoutFiredRef.current = false;
      if (data.resume_count > 0) {
        toast.info(`Resuming assessment (Resume #${data.resume_count}). Time remaining: ${formatTime(data.time_remaining)}`);
      }

    } catch (error) {
      console.error('Error fetching assessment:', error);
      toast.error('Failed to load assessment');
      navigateRef.current('/user/assessments');
    } finally {
      if (showLoading) {
        setLoading(false);
        initialLoadRef.current = false;
      }
      hasFetchedRef.current = true;
    }
  }, [apiBaseUrl, mappingId]);
  useEffect(() => {
    if (!apiBaseUrl || !mappingId) return;
    hasFetchedRef.current = false;
    initialLoadRef.current = true;
    fetchAssessmentData();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (progressSaveRef.current) clearInterval(progressSaveRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      writes.dispose();
    };
  }, [apiBaseUrl, mappingId, fetchAssessmentData]);
  useEffect(() => {
    if (!isSecureWindow) return;
    const handleBeforeUnload = e => {
      if (exitingRef.current) return;
      e.preventDefault();
      e.returnValue = 'You have an assessment in progress. Are you sure you want to leave?';
      return e.returnValue;
    };
    const handleKeyDown = e => {
      if (exitingRef.current) return;
      if (e.altKey && e.key === 'F4') {
        e.preventDefault();
        setShowCloseWarning(true);
        return;
      }
      if (e.ctrlKey && e.key === 'w') {
        e.preventDefault();
        setShowCloseWarning(true);
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key === 'W') {
        e.preventDefault();
        setShowCloseWarning(true);
        return;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isSecureWindow]);
  useEffect(() => {
    if (!assessmentData) return;
    let lastTick = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastTick) / 1000);
      if (elapsed < 1) return;
      lastTick += elapsed * 1000;
      setTimeRemaining(prev => Math.max(0, prev - elapsed));
      setTotalTimeWorked(prev => prev + elapsed);
      if (assessmentData.timing_mode !== 'OVERALL') setSegmentTimeRemaining(prev => Math.max(0, prev - elapsed));
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [assessmentData]);
  useEffect(() => {
    if (!assessmentData) return;
    if (timeRemaining <= 0) {
      if (!autoSubmitFiredRef.current) timeoutActionsRef.current.autoSubmit?.();
    } else if (assessmentData.timing_mode !== 'OVERALL' && segmentTimeRemaining <= 0 && !segmentTimeoutFiredRef.current) {
      segmentTimeoutFiredRef.current = true;
      timeoutActionsRef.current.segmentTimeout?.();
    }
  }, [assessmentData, timeRemaining, segmentTimeRemaining]);
  useEffect(() => {
    if (!testEntered || !isConfigFlagEnabled(assessmentData?.proctoring?.proctoring_enabled, false)) return;
    // Permission/select dialogs may blur without leaving the assessment tab.
    const handleVisibilityChange = () => {
      if (!document.hidden || exitingRef.current) return;
      const count = ++switchCountRef.current;
      setTabSwitchCount(count);
      const maxAllowed = assessmentData.proctoring.max_tab_switch_allowed ?? -1;
      logProctoringEvent('TAB_SWITCH', { count, maxAllowed });
      const exceeded = maxAllowed >= 0 && count > maxAllowed;
      setIsTabLimitExceeded(exceeded);
      setShowTabSwitchModal(true);
      if (exceeded && !countdownTimerRef.current) startExceededCountdown();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [testEntered, assessmentData]);
  useEffect(() => {
    if (!testEntered || !isConfigFlagEnabled(assessmentData?.proctoring?.full_screen_mandatory, false)) return;
    const handleFullScreenChange = () => {
      const isFS = !!document.fullscreenElement;
      setIsFullScreen(isFS);
      if (!isFS && !exitingRef.current) {
        setShowFullscreenRequiredModal(true);
        logProctoringEvent('FULLSCREEN_EXIT');
      } else {
        setShowFullscreenRequiredModal(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullScreenChange);
    if (!document.fullscreenElement) {
      setShowFullscreenRequiredModal(true);
    }
    return () => document.removeEventListener('fullscreenchange', handleFullScreenChange);
  }, [assessmentData, testEntered]);
  useEffect(() => {
    if (!testEntered || !isConfigFlagEnabled(assessmentData?.proctoring?.full_screen_mandatory, false)) return;
    const handleKeyDown = e => {
      if (e.key === 'Escape' && isFullScreen) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [assessmentData, isFullScreen, testEntered]);
  const disableCopyPaste = isConfigFlagEnabled(assessmentData?.proctoring?.disable_copy_paste, false);
  const disableRightClick = isConfigFlagEnabled(assessmentData?.proctoring?.disable_right_click, false);
  useAssessmentClipboardGuard(testEntered && disableCopyPaste);
  useEffect(() => {
    if (!testEntered || !disableRightClick) return;
    const preventContextMenu = e => {
      e.preventDefault();
    };
    document.addEventListener('contextmenu', preventContextMenu, true);
    return () => document.removeEventListener('contextmenu', preventContextMenu, true);
  }, [disableRightClick, testEntered]);
  useEffect(() => {
    if (showFullscreenRequiredModal && typeof document !== 'undefined') {
      const active = document.activeElement;
      if (active && typeof active.blur === 'function') active.blur();
    }
  }, [showFullscreenRequiredModal]);
  const enterFullScreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
      setIsFullScreen(true);
      setPendingFullscreenExit(false);
      setShowFullscreenRequiredModal(false);
    } catch (error) {
      throw new Error('Fullscreen was blocked. Allow fullscreen in your browser and try again.', {cause: error});
    }
  };
  const handleConfirmExitFullscreen = () => {
    setPendingFullscreenExit(true);
    setShowFullscreenExitModal(false);
    logProctoringEvent('FULLSCREEN_EXIT_CONFIRMED');
    if (document.fullscreenElement) {
      document.exitFullscreen().then(() => {
        setIsFullScreen(false);
        setProctoringWarning('You have exited fullscreen mode. Click "Return to Fullscreen" to continue.');
      });
    }
  };
  const handleCancelExitFullscreen = () => {
    setShowFullscreenExitModal(false);
  };
  const handleReturnToFullscreen = () => {
    setProctoringWarning(null);
    enterFullScreen().catch(error => toast.error(error.message));
  };
  const logProctoringEvent = async (eventType, details = {}) => {
    try {
      let segment = assessmentData?.segments?.[currentSegmentIndex];
      await authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/proctoring-log`, {
        method: 'POST',
        body: JSON.stringify({
          event_type: eventType,
          details,
          segment_id: segment?.id
        })
      });
    } catch (error) {
      console.error('Failed to log proctoring event:', error);
    }
  };
  const saveProgress = useCallback(async () => {
    if (!apiBaseUrl || !mappingId || !assessmentData) return;
    try {
      const currentSegment = assessmentData?.segments?.[currentSegmentIndex];
      const segmentId = currentSegment?.id || null;
      const segmentDuration = currentSegment?.segment_duration || 0;
      const timeSpent = segmentDuration - segmentTimeRemaining;
      await writes.enqueue("progress", () => authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/save-progress`, {
        method: 'POST',
        body: JSON.stringify({
          current_segment_index: currentSegmentIndex,
          current_question_index: currentQuestionIndex,
          time_remaining: timeRemaining,
          segment_time_remaining: segmentTimeRemaining,
          total_time_worked: totalTimeWorked,
          segment_id: segmentId,
          time_spent: timeSpent > 0 ? timeSpent : 0
        })
      }));
      return true;
    } catch (error) {
      console.error('Failed to save progress:', error);
      return false;
    }
  }, [apiBaseUrl, mappingId, assessmentData, currentSegmentIndex, currentQuestionIndex, timeRemaining, segmentTimeRemaining, totalTimeWorked, authFetch, writes]);
  const saveProgressRef = useRef(saveProgress);
  useEffect(() => {
    saveProgressRef.current = saveProgress;
  }, [saveProgress]);
  useEffect(() => {
    if (assessmentData) {
      questionEnterTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      saveProgress();
    }
  }, [currentQuestionIndex, currentSegmentIndex, assessmentData]);
  useEffect(() => {
    if (!assessmentData) return;
    progressSaveRef.current = setInterval(() => {
      if (!exitingRef.current && !segmentTimeoutFiredRef.current) saveProgressRef.current();
    }, PROGRESS_SAVE_INTERVAL * 1000);
    const handleBeforeUnload = () => {
      if (exitingRef.current) return;
      saveProgressRef.current();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      if (progressSaveRef.current) {
        clearInterval(progressSaveRef.current);
      }
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [assessmentData, testEntered]);
  const handleAutoSubmit = async (reason = 'Assessment time expired') => {
    if (autoSubmitFiredRef.current) return;
    autoSubmitFiredRef.current = true;
    setForcedReason(reason);
    await submitAssessment(true);
  };
  const startExceededCountdown = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    setTabSwitchCountdown(5);
    const endTime = Date.now() + 5000;
    countdownTimerRef.current = setInterval(() => {
      const remaining = Math.ceil((endTime - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setTabSwitchCountdown(0);
        timeoutActionsRef.current.autoSubmit('Tab switch limit exceeded');
      } else {
        setTabSwitchCountdown(remaining);
      }
    }, 100);
  };
  const handleSegmentTimeout = () => {
    if (currentSegmentIndex < (assessmentData?.segments?.length || 1) - 1) {
      setShowSubmitModal(false);
      setShowSegmentSubmitModal(false);
      setShowSegmentEndModal(true);
    } else if (!autoSubmitFiredRef.current) {
      handleAutoSubmit();
    }
  };
  timeoutActionsRef.current = { autoSubmit: handleAutoSubmit, segmentTimeout: handleSegmentTimeout };
  const updateSegmentAnswerCache = nextAnswers => {
    const segId = assessmentData?.segments?.[currentSegmentIndex]?.id;
    if (segId) {
      segmentAnswersCacheRef.current[segId] = {
        ...nextAnswers
      };
    }
  };
  const sendAnswer = body => authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/save-answer`, {
    method: 'POST',
    body: JSON.stringify(body)
  });
  const saveAnswer = body => writes.enqueue(body.question_id, () => sendAnswer(body));
  const warnUnsaved = () => toast.error('Answer not saved. Check your connection and retry.', {toastId: 'answer-save'});
  const runNavigation = action => {
    if (exitingRef.current || segmentTimeoutFiredRef.current) return;
    return runExclusive(action).catch(warnUnsaved);
  };
  const scheduleProgrammingDraftSave = (questionId, code, language) => {
    saveAssessmentDraft(mappingId, questionId, code, language);
    writes.schedule(questionId, code, () => sendAnswer({
      question_id: questionId, question_type: 'PROGRAMMING', answer: code, language
    }), warnUnsaved);
  };
  const normalizeMcqAnswer = answer => {
    if (Array.isArray(answer)) {
      return answer.map(v => {
        const n = Number(v);
        return Number.isNaN(n) ? v : n;
      });
    }
    const n = Number(answer);
    return Number.isNaN(n) ? answer : n;
  };
  const handleAnswerChange = async (questionId, answer, type) => {
    if (exitingRef.current || segmentTimeoutFiredRef.current) return;
    const storedAnswer = type === 'MCQ' ? normalizeMcqAnswer(answer) : answer;
    const newAnswers = {
      ...answers,
      [questionId]: storedAnswer
    };
    setAnswers(newAnswers);
    updateSegmentAnswerCache(newAnswers);
    if (type === 'PROGRAMMING') return;
    let timeTakenMs = 0;
    if (type === 'MCQ') {
      accumulateQuestionTime(questionId);
      timeTakenMs = consumeQuestionTime(questionId);
    }
    await saveAnswer({
      question_id: questionId, question_type: type, answer: storedAnswer, time_taken_ms: timeTakenMs
    }).catch(warnUnsaved);
  };
  const currentQuestion = questions[currentQuestionIndex];
  const currentSegment = assessmentData?.segments?.[currentSegmentIndex];
  const [review, setReview] = useState(() => new Map());
  const segmentKey = currentSegment?.id ?? currentSegmentIndex;
  const questionId = currentQuestion?.id;
  const answeredCount = questions.filter(q => isQuestionAnswered(answers, q)).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;
  useEffect(() => {
    if (!testEntered || questionId == null) return;
    setReview(previous => {
      const segment = previous.get(segmentKey);
      if (segment?.visited.has(questionId) && segment.allAnswered === allAnswered) return previous;
      const visited = new Set(segment?.visited).add(questionId);
      return new Map(previous).set(segmentKey, {visited, allAnswered});
    });
  }, [testEntered, segmentKey, questionId, allAnswered]);
  const isProgrammingQuestion = currentQuestion && (currentQuestion.type === 'PROGRAMMING' || currentQuestion.question_type === 'PROGRAMMING');
  const canGoBack = currentQuestionIndex > 0;
  const canGoNext = currentQuestionIndex < questions.length - 1;
  const isLastQuestion = currentQuestionIndex === questions.length - 1;
  const isLastSegment = currentSegmentIndex === (assessmentData?.segments?.length || 1) - 1;
  const handlePrevious = () => runNavigation(async () => {
    if (canGoBack) {
      await saveCurrentProgress();
      setCurrentQuestionIndex(prev => prev - 1);
    }
  });
  const saveCurrentProgress = async () => {
    if (!assessmentData || !currentQuestion) return;
    accumulateQuestionTime(currentQuestion.id);
    const progress = saveProgressRef.current?.();
    const qType = currentQuestion.question_type || currentQuestion.type;
    if (qType === 'MCQ') {
      const currentAnswer = getQuestionAnswerValue(answers, currentQuestion.id);
      const hasSelection = Array.isArray(currentAnswer) ? currentAnswer.length > 0 : currentAnswer !== undefined && currentAnswer !== null && currentAnswer !== '';
      if (hasSelection) {
        await saveAnswer({
          question_id: currentQuestion.id, question_type: 'MCQ', answer: currentAnswer,
          time_taken_ms: consumeQuestionTime(currentQuestion.id)
        });
      }
    }
    if (!await progress) throw new Error('Progress could not be saved. Please retry.');
    await writes.flush();
  };
  const cacheCurrentSegmentAnswers = () => {
    const segId = assessmentData?.segments?.[currentSegmentIndex]?.id;
    if (segId) {
      segmentAnswersCacheRef.current[segId] = {
        ...answers
      };
    }
  };
  const handleNext = () => runNavigation(async () => {
    await saveCurrentProgress();
    if (canGoNext) {
      setCurrentQuestionIndex(prev => prev + 1);
    } else if (isLastQuestion) {
      if (isLastSegment) {
        setShowSubmitModal(true);
      } else {
        setShowSegmentSubmitModal(true);
      }
    }
  });
  const handleJumpToQuestion = (index) => runNavigation(async () => {
    if (index >= 0 && index < questions.length) {
      await saveCurrentProgress();
      setCurrentQuestionIndex(index);
      if (compactQuestionNav) setShowQuestionNav(false);
    }
  });
  const handleMoveToNextSegment = () => runExclusive(async () => {
    cacheCurrentSegmentAnswers();
    try {
      await saveCurrentProgress();
      if (exitingRef.current) return;
      const response = await authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/next-segment`, {
        method: 'POST',
        headers: await getAuthHeader()
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to move to next segment');
      }
      const data = await response.json();
      const nextIndex = data.segment_index ?? currentSegmentIndex + 1;
      const nextSegmentSeconds = data.segment_time_remaining ?? data.segment_duration ?? 0;
      const nextQuestions = data.questions || [];
      if (!nextQuestions.length || nextIndex <= currentSegmentIndex) throw new Error('Missing next segment');
      segmentTimeoutFiredRef.current = false;
      setShowSegmentEndModal(false);
      setShowSegmentSubmitModal(false);
      setCurrentSegmentIndex(nextIndex);
      setQuestions(nextQuestions);
      setCurrentQuestionIndex(0);
      setSegmentTimeRemaining(nextSegmentSeconds);
      setAnswers(mergeSegmentAnswers(mappingId, data.saved_answers, nextQuestions, data.segment?.id || assessmentData?.segments?.[nextIndex]?.id, segmentAnswersCacheRef));
      questionEnterTsRef.current = performance.now();
      const segmentName = data.segment?.name || assessmentData?.segments?.[nextIndex]?.name;
      if (segmentName) {
        toast.success(`Moved to ${segmentName}`);
      }
    } catch (error) {
      console.error('Error moving to next segment:', error);
      throw new Error('Could not save or advance. Check your connection and retry.', {cause: error});
    }
  });
  const handleSegmentSwitch = (targetIndex) => runNavigation(async () => {
    if (targetIndex === currentSegmentIndex) return;
    cacheCurrentSegmentAnswers();
    await saveCurrentProgress();
    if (exitingRef.current || segmentTimeoutFiredRef.current) return;
    try {
      const response = await authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/switch-segment`, {
        method: 'POST',
        body: JSON.stringify({
          segment_index: targetIndex
        })
      });
      if (response.ok) {
        const data = await response.json();
        const segmentQuestions = data.questions || [];
        segmentTimeoutFiredRef.current = false;
        setShowSegmentEndModal(false);
        setCurrentSegmentIndex(targetIndex);
        setQuestions(segmentQuestions);
        setCurrentQuestionIndex(0);
        setSegmentTimeRemaining(data.segment_time_remaining ?? data.segment_duration ?? 0);
        setAnswers(mergeSegmentAnswers(mappingId, data.saved_answers, segmentQuestions, data.segment?.id || assessmentData?.segments?.[targetIndex]?.id, segmentAnswersCacheRef));
        questionEnterTsRef.current = performance.now();
        toast.success(`Switched to ${assessmentData.segments[targetIndex]?.name || 'segment'}`);
      } else {
        const errorData = await response.json().catch(() => ({}));
        toast.error(errorData.error || 'Cannot switch segment');
      }
    } catch (error) {
      console.error('Error switching segment:', error);
      toast.error('Failed to switch segment');
    }
  });
  const submitSavedProgrammingAnswers = async () => {
    for (const q of questions) {
      const qType = q.question_type || q.type;
      if (qType !== 'PROGRAMMING') continue;
      const code = getQuestionAnswerValue(answers, q.id);
      if (typeof code !== 'string' || !code.trim()) continue;
      const firstLang = q.allowed_languages?.[0];
      const language = answers[`${q.id}_lang`] || firstLang?.key || LANGUAGE_KEY_MAP[firstLang?.name] || 'python';
      const key = `${mappingId}:${q.id}`;
      const graded = gradedAnswersRef.current.get(key);
      if (graded?.code === code && graded.language === language) continue;
      try {
        accumulateQuestionTime(q.id);
        const codeTimeMs = consumeQuestionTime(q.id);
        await writes.enqueue(q.id, () => authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/submit-code`, {
          method: 'POST',
          body: JSON.stringify({
            question_id: q.id,
            code,
            language,
            time_taken_ms: codeTimeMs
          }),
          signal: AbortSignal.timeout(25000)
        }), false);
      } catch (error) {
        throw new Error('Failed to submit saved code.', {cause: error});
      }
      gradedAnswersRef.current.set(key, { code, language });
    }
  };
  const submitAssessment = async (isAutoSubmit = false) => {
    if (exitingRef.current) return false;
    setSubmissionFailed(false);
    try {
      setSubmitting(true);
      exitingRef.current = true;
      await writes.flush();
      await submitSavedProgrammingAnswers();
      const response = await authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers,
          is_auto_submit: isAutoSubmit,
          time_taken: (assessmentData?.total_duration || 0) - timeRemaining
        }),
        signal: AbortSignal.timeout(60000)
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to submit');
      }
      const data = await response.json();
      if (document.fullscreenElement) {
        Promise.resolve().then(() => document.exitFullscreen()).catch(() => toast.warning('Submitted. Press Escape to exit fullscreen.'));
      }
      toast.success('Assessment submitted successfully!');
      setShowSubmitModal(false);
      if (isSecureWindow) {
        setTimeout(() => {
          window.close();
          if (!window.closed) {
            navigate('/user/assessments');
          }
        }, 2000);
      } else {
        if (data.show_score) {
          navigate(`/user/assessments/${mappingId}/results`, {
            state: {
              immediate: true,
              score: data.score
            }
          });
        } else {
          navigate('/user/assessments');
        }
      }
      return true;
    } catch (error) {
      console.error('Error submitting:', error);
      toast.error('Failed to submit assessment');
      exitingRef.current = false;
      setSubmissionFailed(true);
      if (!autoSubmitFiredRef.current) setShowSubmitModal(true);
      return false;
    } finally {
      setSubmitting(false);
    }
  };
  const formatTime = seconds => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor(seconds % 3600 / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };
  const getQuestionStatus = index => {
    const q = questions[index];
    if (!q) return '';
    if (index === currentQuestionIndex) return 'current';
    if (isQuestionAnswered(answers, q)) return 'answered';
    return review.get(segmentKey)?.visited.has(q.id) ? 'visited' : 'not visited';
  };
  if (loading) {
    return <PageContent className={`${styles.assessmentTakePage} ${styles.loading}`} view="AssessmentTake">
        <div className={styles.spinner}></div>
        <p>Loading assessment...</p>
      </PageContent>;
  }
  if (!assessmentData) {
    return <PageContent className={`${styles.assessmentTakePage} ${styles.error}`} view="AssessmentTake" backAction={<Button variant="secondary" onClick={() => navigate('/user/assessments')}>Back to Assessments</Button>} title="Assessment Take">
        <h3>Could not load assessment</h3>

      </PageContent>;
  }
  if (questions.length === 0) {
    return <PageContent className={`${styles.assessmentTakePage} ${styles.error}`} view="AssessmentTake" backAction={<Button variant="secondary" onClick={() => navigate('/user/assessments')}>Back to Assessments</Button>} title="Assessment Take">
        <h3>No questions available for this segment</h3>
        <p>Please contact your administrator or try resuming again later.</p>

      </PageContent>;
  }
  const questionNavigation = <>
            {}
            {assessmentData?.segments && assessmentData.segments.length > 1 && <div className={styles.segmentsSection}>
                <h3>Segments</h3>
                <div className={styles.segmentsList}>
                  {assessmentData.segments.map((segment, index) => {
              const isCurrentSegment = index === currentSegmentIndex;
              const completed = !isCurrentSegment && review.get(segment.id ?? index)?.allAnswered;
              const isFutureSegment = index > currentSegmentIndex;
              const allowSegmentSwitch = isConfigFlagEnabled(assessmentData.allow_segment_switch, true);
              const canSwitch = allowSegmentSwitch && !isCurrentSegment;
              const segmentTitle = isCurrentSegment ? segment.name : !allowSegmentSwitch ? isFutureSegment ? 'Complete current segment first' : 'Segment navigation is disabled' : `Go to ${segment.name}`;
              return <ActionButton variant="secondary" key={segment.id} className={`${styles.segmentItem} ${isCurrentSegment ? styles.segmentItemCurrent : ''} ${completed ? styles.segmentItemCompleted : ''} ${isFutureSegment && !allowSegmentSwitch ? styles.segmentItemUpcoming : ''}`} onClick={() => canSwitch && handleSegmentSwitch(index)} disabled={!canSwitch} aria-disabled={navigationPending || undefined} title={segmentTitle}>
                        <span className={styles.segmentNumber}>{index + 1}</span>
                        <span className={styles.segmentName}>{segment.name}</span>
                        {isCurrentSegment && <span className={styles.segmentBadgeCurrent}>Current</span>}
                        {completed && <svg role="img" aria-label="All questions answered" className={styles.checkIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>}
                      </ActionButton>;
            })}
                </div>
              </div>}

            <div className={styles.navHeader}>
              <h3>{assessmentData.segments?.length > 1 ? 'Questions in this segment' : 'Questions'}</h3>
              <div className={styles.navStats}>
                <span className={`${styles.stat} ${styles.statAnswered}`}>{answeredCount} answered</span>
                <span className={styles.stat}>{questions.length - answeredCount} remaining</span>
              </div>
            </div>
            <div className={styles.navGrid}>
              {questions.map((q, index) => {
            const status = getQuestionStatus(index);
            return <ActionButton variant="secondary" key={q.id || index} className={`${styles.navItem} ${status === 'current' ? styles.navItemCurrent : ''} ${status === 'answered' ? styles.navItemAnswered : ''} ${status === 'visited' ? styles.navItemVisited : ''}`} aria-label={`Question ${index + 1}, ${status}`} aria-current={index === currentQuestionIndex ? 'step' : undefined} aria-disabled={navigationPending || undefined} onClick={() => handleJumpToQuestion(index)}>
                    {index + 1}
                  </ActionButton>;
          })}
            </div>
            <div className={styles.navLegend}>
              <span className={styles.legendItem}><span className={`${styles.dot} ${styles.dotCurrent}`}></span> Current</span>
              <span className={styles.legendItem}><span className={`${styles.dot} ${styles.dotAnswered}`}></span> Answered</span>
              <span className={styles.legendItem}><span className={`${styles.dot} ${styles.dotVisited}`}></span> Visited</span>
              <span className={styles.legendItem}><span className={styles.dot}></span> Not visited</span>
            </div>

          </>;
  return <PageContent className={`${styles.assessmentTakePage} ${isFullScreen ? styles.fullscreen : ''}`} view="AssessmentTake">
      {}


      {}
      {proctoringWarning && <div className={styles.proctoringWarning}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>{proctoringWarning}</span>
          {pendingFullscreenExit && assessmentData?.proctoring?.full_screen_mandatory && <ActionButton variant="secondary" onClick={handleReturnToFullscreen} style={{
        background: 'var(--bg-card)',
        color: 'var(--error)',
        padding: '4px 12px',
        borderRadius: '4px',
        fontWeight: '600',
        marginLeft: '8px'
      }}>
              Return to Fullscreen
            </ActionButton>}
          <ActionButton variant="secondary" onClick={() => setProctoringWarning(null)}>×</ActionButton>
        </div>}

      {}
      <Toolbar className="cz-context-bar attempt-toolbar"><div className={styles.headerLeft}><h1 className="cz-session-title">{assessmentData.display_name || assessmentData.administrator_name || assessmentData.assessment_title}</h1>{currentSegment && <span className={styles.segmentBadge}>{currentSegment.name}</span>}</div><div className={styles.headerCenter}><div className={styles.timer} aria-label="Assessment time remaining"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg><span className={timeRemaining < 300 ? styles.timerWarning : ''}>{formatTime(timeRemaining)}</span></div>{assessmentData.timing_mode !== 'OVERALL' && <div className={`${styles.timer} ${styles.segmentTimer}`}>
              <span className={styles.timerLabel}>Segment time</span>
              <span className={segmentTimeRemaining < 60 ? styles.timerWarning : ''}>
                {formatTime(segmentTimeRemaining)}
              </span>
            </div>}</div><div className={styles.headerRight}><span className={styles.progressText}>
            Question {currentQuestionIndex + 1} of {questions.length}{assessmentData.segments?.length > 1 && ' in this segment'}</span><ActionButton variant="secondary" className={styles.toggleNavBtn} onClick={() => setShowQuestionNav(!showQuestionNav)} aria-expanded={showQuestionNav} aria-controls="assessment-question-navigation" aria-label={showQuestionNav ? 'Hide questions' : 'Show questions'} title={showQuestionNav ? 'Hide navigation' : 'Show navigation'}><span>{showQuestionNav ? 'Hide questions' : 'Show questions'}</span>

          </ActionButton><ActionButton variant="primary" className={styles.submitBtn} aria-disabled={navigationPending || undefined} onClick={() => runNavigation(async () => { await saveCurrentProgress(); isLastSegment ? setShowSubmitModal(true) : setShowSegmentSubmitModal(true) })}>
              {isLastSegment ? 'Submit Test' : 'Submit Segment'}
            </ActionButton></div></Toolbar>

      <div className={`${styles.assessmentBody} ${!showQuestionNav ? styles.navigationHidden : ''}`}>
        {}
        <section className={`${styles.questionArea} ${isProgrammingQuestion ? styles.questionAreaProgramming : ''}`}>
          {currentQuestion ? <div className={`${styles.questionContainer} ${isProgrammingQuestion ? styles.questionContainerProgramming : ''}`}>
              <div className={styles.questionHeader}>
                <span className={styles.questionNumber} aria-live="polite">Question {currentQuestionIndex + 1}</span>
                <span className={styles.questionType}>
                  {currentQuestion.type === 'PROGRAMMING' || currentQuestion.question_type === 'PROGRAMMING' ? 'Coding' : 'MCQ'}
                </span>
              </div>

              {currentQuestion.type === 'MCQ' || currentQuestion.question_type === 'MCQ' ? <div className={styles.mcqQuestion}>
                  <div className={styles.questionText} dangerouslySetInnerHTML={{
              __html: safeHtml(currentQuestion.question_text || currentQuestion.name || currentQuestion.description || 'Question not available')
            }} />

                  <div className={styles.optionsList}>
                    {(currentQuestion.options || []).map((option, idx) => {
                const optionValue = option.value ?? option.id;
                const optionText = option.text || option.option_text || `Option ${idx + 1}`;
                const isMultiSelect = currentQuestion.is_multiselect || currentQuestion.is_multi_select;
                const currentAnswer = getQuestionAnswerValue(answers, currentQuestion.id);
                const optionId = Number(optionValue);
                const isSelected = isMultiSelect ? Array.isArray(currentAnswer) && currentAnswer.some(v => Number(v) === optionId) : Number(currentAnswer) === optionId;
                return <label key={option.id || idx} className={`${styles.optionItem} ${isSelected ? styles.optionItemSelected : ''}`}>
                          <input type={isMultiSelect ? 'checkbox' : 'radio'} name={`question-${currentQuestion.id}`} value={optionValue} checked={isSelected} onChange={e => {
                    if (isMultiSelect) {
                      const current = Array.isArray(currentAnswer) ? currentAnswer : [];
                      const newVal = e.target.checked ? [...current, optionId] : current.filter(v => Number(v) !== optionId);
                      handleAnswerChange(currentQuestion.id, newVal, 'MCQ');
                    } else {
                      handleAnswerChange(currentQuestion.id, optionId, 'MCQ');
                    }
                  }} />
                          <span className={styles.optionMarker}>{String.fromCharCode(65 + idx)}</span>
                          <span className={styles.optionText} dangerouslySetInnerHTML={{
                    __html: safeHtml(optionText)
                  }} />
                        </label>;
              })}
                  </div>
                  {(!currentQuestion.options || currentQuestion.options.length === 0) && <p className={styles.noOptions}>No options available for this question.</p>}
                </div> : currentQuestion.type === 'PROGRAMMING' || currentQuestion.question_type === 'PROGRAMMING' ? <div ref={problemContainerRef} className={styles.programmingQuestion} style={{"--problem-width": `${problemWidth}%`}}>
                  {}
                  <div className={styles.problemPanel}>
                    <div className={styles.problemContent}>
                      {}
                      <div className={styles.problemDescription}>
                        <h4 className={styles.sectionTitle}>Description</h4>
                        <div className={styles.descriptionContent} dangerouslySetInnerHTML={{
                    __html: safeHtml(currentQuestion.problem_statement || currentQuestion.description || currentQuestion.name || 'Question not available')
                  }} />
                      </div>

                      {}
                      {(currentQuestion.input_format || currentQuestion.output_format) && <div className={styles.formatSection}>
                          {currentQuestion.input_format && <div className={styles.formatBlock}>
                              <h4 className={styles.sectionTitle}>Input Format</h4>
                              <div className={styles.formatContent} dangerouslySetInnerHTML={{
                      __html: safeHtml(currentQuestion.input_format)
                    }} />
                            </div>}
                          {currentQuestion.output_format && <div className={styles.formatBlock}>
                              <h4 className={styles.sectionTitle}>Output Format</h4>
                              <div className={styles.formatContent} dangerouslySetInnerHTML={{
                      __html: safeHtml(currentQuestion.output_format)
                    }} />
                            </div>}
                        </div>}

                      {}
                      {currentQuestion.constraints && <div className={styles.constraintsSection}>
                          <h4 className={styles.sectionTitle}>Constraints</h4>
                          <div className={styles.constraintsContent} dangerouslySetInnerHTML={{
                    __html: safeHtml(currentQuestion.constraints)
                  }} />
                        </div>}

                      {}
                      {currentQuestion.examples && currentQuestion.examples.length > 0 && <div className={styles.examplesSection}>
                          <h4 className={styles.sectionTitle}>Examples</h4>
                          {currentQuestion.examples.map((example, idx) => <div key={idx} className={styles.exampleItem}>
                              <div className={styles.exampleHeader}>Example {idx + 1}</div>
                              <div className={styles.exampleIo}>
                                <div className={styles.ioBlock}>
                                  <span className={styles.ioLabel}>Input:</span>
                                  <pre tabIndex={0} className={styles.ioContent}>{example.input}</pre>
                                </div>
                                <div className={styles.ioBlock}>
                                  <span className={styles.ioLabel}>Output:</span>
                                  <pre tabIndex={0} className={styles.ioContent}>{example.output}</pre>
                                </div>
                              </div>
                              {example.explanation && <div className={styles.exampleExplanation}>
                                  <span className={styles.ioLabel}>Explanation:</span>
                                  <p>{example.explanation}</p>
                                </div>}
                            </div>)}
                        </div>}

                      {}
                      {(() => {
                  const visibleTestCases = (currentQuestion.test_cases || []).filter(tc => !tc.is_hidden);
                  if (visibleTestCases.length === 0) return null;
                  return <div className={styles.testCasesSection}>
                            <h4 className={styles.sectionTitle}>Sample Test Cases</h4>
                            <div className={styles.testCasesList}>
                              {visibleTestCases.map((testCase, idx) => <div key={testCase.id || idx} className={styles.testCaseItem}>
                                  <div className={styles.testCaseHeader}>
                                    <span className={styles.testCaseNumber}>Test Case {idx + 1}</span>
                                    {testCase.description && <span className={styles.testCaseDesc}>{testCase.description}</span>}
                                  </div>
                                  <div className={styles.testCaseIo}>
                                    <div className={styles.ioBlock}>
                                      <span className={styles.ioLabel}>Input:</span>
                                      <pre tabIndex={0} className={styles.ioContent}>{testCase.input || testCase.input_data}</pre>
                                    </div>
                                    <div className={styles.ioBlock}>
                                      <span className={styles.ioLabel}>Expected Output:</span>
                                      <pre tabIndex={0} className={styles.ioContent}>{testCase.expected_output || testCase.output}</pre>
                                    </div>
                                  </div>
                                </div>)}
                            </div>
                            <p className={styles.hiddenTestsNote}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="16" x2="12" y2="12" />
                                <line x1="12" y1="8" x2="12.01" y2="8" />
                              </svg>
                              Additional hidden test cases will be used to evaluate your solution.
                            </p>
                          </div>;
                })()}
                    </div>
                  </div>

                  {}
                  <ResizeHandle containerRef={problemContainerRef} value={problemWidth} onChange={setProblemWidth} min={25} max={55} step={2} label="Resize problem panel" className={styles.problemResizer} />
                  <div className={styles.codeEditorWrapper}>
                    <CodeEditor key={`code-q-${currentQuestion.id}`} questionId={currentQuestion.id} disableCopyPaste={disableCopyPaste} initialCode={(() => {
                const code = getQuestionAnswerValue(answers, currentQuestion.id);
                return typeof code === 'string' ? code : currentQuestion.boilerplate_code || '';
              })()} initialLanguage={answers[`${currentQuestion.id}_lang`] || ''} allowedLanguages={currentQuestion.allowed_languages || []} codeTemplates={currentQuestion.code_templates || []} testCases={currentQuestion.test_cases || []} assessmentMode={true} assessmentMappingId={mappingId} assessmentSegmentId={currentSegment?.id} onCodeChange={(code, language) => {
                if (exitingRef.current || segmentTimeoutFiredRef.current) return;
                setAnswers(prev => {
                  const next = {
                    ...prev,
                    [currentQuestion.id]: code,
                    [`${currentQuestion.id}_lang`]: language
                  };
                  updateSegmentAnswerCache(next);
                  return next;
                });
                scheduleProgrammingDraftSave(currentQuestion.id, code, language);
              }} onSaveCode={async ({
                code,
                language
              }) => {
                setAnswers(prev => ({
                  ...prev,
                  [currentQuestion.id]: code,
                  [`${currentQuestion.id}_lang`]: language
                }));
                accumulateQuestionTime(currentQuestion.id);
                const codeTimeMs = consumeQuestionTime(currentQuestion.id);
                await saveAnswer({
                  question_id: currentQuestion.id, question_type: 'PROGRAMMING', answer: code,
                  language, time_taken_ms: codeTimeMs
                });
              }} onSubmit={async submissionData => {
                setAnswers(prev => ({
                  ...prev,
                  [currentQuestion.id]: submissionData.code,
                  [`${currentQuestion.id}_lang`]: submissionData.language
                }));
                accumulateQuestionTime(currentQuestion.id);
                const codeTimeMs = consumeQuestionTime(currentQuestion.id);
                try {
                  const response = await writes.enqueue(currentQuestion.id, () => authFetch(`${apiBaseUrl}/api/assessment/user/assessments/${mappingId}/submit-code`, {
                    method: 'POST',
                    body: JSON.stringify({
                      question_id: currentQuestion.id,
                      code: submissionData.code,
                      language: submissionData.language,
                      time_taken_ms: codeTimeMs
                    })
                  }), false);
                  const data = await response.json();
                  if (response.ok) gradedAnswersRef.current.set(`${mappingId}:${currentQuestion.id}`, {
                    code: submissionData.code,
                    language: submissionData.language
                  });
                  toast.success(`Code submitted! ${data.test_cases_passed}/${data.test_cases_total} test cases passed`);
                  return {
                    success: true,
                    testCasesPassed: data.test_cases_passed,
                    testCasesTotal: data.test_cases_total,
                    score: data.score,
                    results: data.results,
                    hiddenPassed: data.hidden_passed,
                    hiddenTotal: data.hidden_total
                  };
                } catch (error) {
                  console.error('Code submission error:', error);
                  toast.error('Code submission error');
                }
                return {
                  success: false
                };
              }} />
                  </div>
                </div> : <div className={styles.unknownQuestion}>
                  <div className={styles.questionText} dangerouslySetInnerHTML={{
              __html: safeHtml(currentQuestion.description || currentQuestion.name || 'Question content not available')
            }} />
                </div>}
            </div> : <div className={styles.noQuestion}>
              <p>No question available</p>
            </div>}

          {}
          <div className={`${styles.navigationButtons} attempt-question-actions`}>
            <Button variant="secondary" onClick={handlePrevious} aria-disabled={navigationPending || undefined} disabled={!canGoBack}>
              Previous
            </Button>
            {!isLastQuestion && <Button variant="primary" onClick={handleNext} aria-disabled={navigationPending || undefined}>Next</Button>}
          </div>
        </section>

        {}
        {compactQuestionNav ? <Dialog id="assessment-question-navigation" open={showQuestionNav} title="Questions" onClose={() => setShowQuestionNav(false)}>{showQuestionNav && questionNavigation}</Dialog> : showQuestionNav && <aside id="assessment-question-navigation" aria-label="Assessment questions" className={`${styles.questionNav} ${showQuestionNav ? styles.questionNavVisible : ''}`}>{questionNavigation}</aside>}
      </div>

      {}


      {}


      {}


      {}


      {}


      {}

    {forcedReason ? <Dialog open title={forcedReason} dismissible={false} busy={submitting}
      footer={submissionFailed && <ActionButton variant="primary" disabled={submitting} onClick={() => submitAssessment(true)}>Retry submission</ActionButton>}>
      {submissionFailed ? <p role="alert">Submission failed. Check your connection and retry. Your answers remain locked.</p>
        : <p role="status">Submitting your assessment. Please keep this window open.</p>}
    </Dialog> : <AssessmentDialogs views={{
      entry: !testEntered,
      fullscreenRequired: testEntered && showFullscreenRequiredModal && !showTabSwitchModal && assessmentData?.proctoring?.full_screen_mandatory,
      fullscreenExit: testEntered && showFullscreenExitModal && !showTabSwitchModal && !showFullscreenRequiredModal,
      submit: testEntered && showSubmitModal && !showTabSwitchModal && !showFullscreenRequiredModal,
      segmentSubmit: testEntered && showSegmentSubmitModal && !showTabSwitchModal && !showFullscreenRequiredModal,
      segmentEnd: testEntered && showSegmentEndModal && !showTabSwitchModal && !showFullscreenRequiredModal,
      closeWarning: testEntered && showCloseWarning && !showTabSwitchModal && !showFullscreenRequiredModal,
      tabSwitch: testEntered && showTabSwitchModal
    }} total={questions.length} answered={answeredCount} multipleSegments={assessmentData.segments?.length > 1} time={formatTime(timeRemaining)} segmentName={currentSegment?.name} allowSegmentSwitch={isConfigFlagEnabled(assessmentData?.allow_segment_switch, true)} switchCount={tabSwitchCount} switchLimit={assessmentData?.proctoring?.max_tab_switch_allowed ?? -1} limitExceeded={isTabLimitExceeded} countdown={tabSwitchCountdown} busy={submitting} onEnterTest={async () => {
      if (isConfigFlagEnabled(assessmentData?.proctoring?.full_screen_mandatory, false)) {
        await enterFullScreen();
      }
      setTestEntered(true);
    }} onEnterFullscreen={enterFullScreen} onStayFullscreen={handleCancelExitFullscreen} onExitFullscreen={handleConfirmExitFullscreen} onCloseSubmit={() => setShowSubmitModal(false)} onSubmit={() => submitAssessment(false)} onCloseSegmentSubmit={() => setShowSegmentSubmitModal(false)} onSubmitSegment={handleMoveToNextSegment} onNextSegment={handleMoveToNextSegment} onContinueWindow={() => setShowCloseWarning(false)} onRetrySubmit={() => submitAssessment(true)} onContinueAfterSwitch={() => setShowTabSwitchModal(false)} />}</PageContent>;
}
export default AssessmentTake;
