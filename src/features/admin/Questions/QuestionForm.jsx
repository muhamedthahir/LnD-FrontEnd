import './questionWorkspace.css';
import { uploadSpreadsheet } from '../../../utils/spreadsheetImport';
import { PageContent, ActionButton, Panel, FieldGroup, FieldRow, Toolbar } from "../../../design/Primitives";
import { DialogLayer, DialogSurface } from "../../../design/Dialog";
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useApi } from '../../../contexts/ApiContext';
import { useAutoLoadMasterData } from "../../../hooks/useMasterData.js";
import { API_ENDPOINTS, DEFAULT_CODE_TEMPLATES, LANGUAGE_KEY_MAP } from "../../../constants/constants.js";
import Dropdown from '../../../components/Dropdown/Dropdown';
import Toggle from '../../../components/Toggle/Toggle';
import RichTextEditor from '../../../components/RichTextEditor/RichTextEditor';
function QuestionForm() {
  const navigate = useNavigate();
  const {
    id
  } = useParams();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(id);
  const returnTo = searchParams.get('returnTo');
  const initialBankId = Number(searchParams.get('bank')) || null;
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const getBackPath = () => {
    return returnTo || (initialBankId ? `/admin/questions/banks/${initialBankId}` : '/admin/questions/list');
  };
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const {
    levels,
    statuses,
    questionTypes,
    languages,
    categories,
    tags,
    questionBanks,
    loadQuestionBanks,
    loadMasterData,
    isLoaded
  } = useAutoLoadMasterData();
  const masterData = {
    levels,
    statuses,
    questionTypes,
    languages,
    categories,
    tags
  };
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    level_id: null,
    question_type_id: null,
    question_bank_id: initialBankId,
    category_id: null,
    status_id: null,
    active: true,
    points: 1,
    negative_marks: 0,
    time_to_solve: null,
    explanation: '',
    hint: '',
    tags: [],
    programming_details: {
      time_limit: null,
      memory_limit: null,
      threshold: null,
      no_of_submission_allowed: null,
      no_of_testcase_to_be_passed: null,
      constraints: '',
      sample_input: '',
      sample_output: '',
      languages: [],
      code_templates: {}
    }
  });
  const [expandedTemplates, setExpandedTemplates] = useState({});
  const [options, setOptions] = useState([{
    text: '',
    is_correct: false,
    order: 0,
    explanation: ''
  }, {
    text: '',
    is_correct: false,
    order: 1,
    explanation: ''
  }]);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [bulkUploadFile, setBulkUploadFile] = useState(null);
  const [bulkUploadLoading, setBulkUploadLoading] = useState(false);
  const [bulkUploadResult, setBulkUploadResult] = useState(null);
  const [bulkUploadType, setBulkUploadType] = useState('mcq');
  const fileInputRef = useRef(null);
  useEffect(() => {
    loadQuestionBanks();
    if (isEditing) {
      fetchQuestion();
    }
    if (isLoaded && !isEditing) {
      const draftStatus = statuses?.find(s => s.name === 'DRAFT');
      if (draftStatus && !formData.status_id) {
        setFormData(prev => ({
          ...prev,
          status_id: draftStatus.id
        }));
      }
    }
  }, [id, isLoaded, statuses]);
  const getSelectedTypeName = () => {
    const type = questionTypes.find(t => t.id === formData.question_type_id);
    return type?.name || '';
  };
  const isProgramming = () => getSelectedTypeName() === 'Programming';
  const isMCQ = () => getSelectedTypeName() === 'MCQ' || getSelectedTypeName() === 'Multi Select';
  const fetchQuestion = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.QUESTIONS.GET(id)}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        const question = data.question;
        const progQuestion = data.programmingQuestion;
        const fetchedOptions = data.options || [];
        setFormData({
          name: question.name || '',
          description: question.description || '',
          level_id: question.level_id || null,
          question_type_id: question.question_type_id || null,
          question_bank_id: question.question_bank_id || null,
          category_id: question.category_id || null,
          status_id: question.status_id || null,
          active: Boolean(question.active),
          points: question.points ?? 1,
          negative_marks: question.negative_marks || 0,
          time_to_solve: question.time_to_solve || null,
          explanation: question.explanation || '',
          hint: question.hint || '',
          tags: question.tags?.map(t => t.id) || [],
          programming_details: progQuestion ? {
            time_limit: progQuestion.time_limit || null,
            memory_limit: progQuestion.memory_limit || null,
            threshold: progQuestion.threshold || null,
            no_of_submission_allowed: progQuestion.no_of_submission_allowed || null,
            no_of_testcase_to_be_passed: progQuestion.no_of_testcase_to_be_passed || null,
            constraints: progQuestion.constraints || '',
            sample_input: progQuestion.sample_input || '',
            sample_output: progQuestion.sample_output || '',
            languages: progQuestion.languages?.map(l => l.id) || [],
            code_templates: data.codeTemplates?.reduce((acc, ct) => {
              acc[ct.language_id] = {
                template_code: ct.template_code || '',
                solution_code: ct.solution_code || ''
              };
              return acc;
            }, {}) || {}
          } : formData.programming_details
        });
        if (fetchedOptions.length > 0) {
          setOptions(fetchedOptions.map(opt => ({
            text: opt.text || '',
            is_correct: opt.is_correct || false,
            order: opt.order || 0,
            explanation: opt.explanation || ''
          })));
        }
        setStep(2);
      } else {
        toast.error('Failed to fetch question');
        navigate(getBackPath());
      }
    } catch (error) {
      console.error('Error fetching question:', error);
      toast.error('Failed to fetch question');
      navigate(getBackPath());
    } finally {
      setLoading(false);
    }
  };
  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    if (field === 'question_bank_id' && value && !isEditing) {
      const selectedBank = questionBanks.find(bank => bank.id === value);
      if (selectedBank) {
        setFormData(prev => ({
          ...prev,
          question_bank_id: value,
          level_id: selectedBank.level_id || prev.level_id,
          category_id: selectedBank.category_id || prev.category_id,
          tags: selectedBank.tags?.length > 0 ? selectedBank.tags.map(t => t.id) : prev.tags
        }));
      }
    }
  };
  const handleCreateNewTag = async tagName => {
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.MASTER_DATA.CREATE_TAG}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        },
        body: JSON.stringify({
          name: tagName
        })
      });
      if (response.ok) {
        const data = await response.json();
        await loadMasterData(true);
        const newTagId = data.tag.id;
        setFormData(prev => ({
          ...prev,
          tags: [...(prev.tags || []), newTagId]
        }));
        toast.success(`Tag "${tagName}" created successfully`);
      } else {
        const errorData = await response.json();
        toast.error(errorData.error || 'Failed to create tag');
      }
    } catch (error) {
      console.error('Error creating tag:', error);
      toast.error('Failed to create tag');
    }
  };
  const getLanguageKey = languageId => {
    const language = languages.find(l => l.id === languageId);
    if (!language) return null;
    return LANGUAGE_KEY_MAP[language.name] || LANGUAGE_KEY_MAP[language.name.toLowerCase()] || null;
  };
  const getLanguageName = languageId => {
    const language = languages.find(l => l.id === languageId);
    return language?.name || '';
  };
  const handleProgrammingChange = (field, value) => {
    if (field === 'languages') {
      const currentTemplates = {
        ...formData.programming_details.code_templates
      };
      const previousLanguages = formData.programming_details.languages || [];
      const newLanguages = value || [];
      newLanguages.forEach(langId => {
        if (!currentTemplates[langId]) {
          const langKey = getLanguageKey(langId);
          if (langKey && DEFAULT_CODE_TEMPLATES[langKey]) {
            currentTemplates[langId] = {
              template_code: DEFAULT_CODE_TEMPLATES[langKey].template,
              solution_code: DEFAULT_CODE_TEMPLATES[langKey].solution
            };
          } else {
            currentTemplates[langId] = {
              template_code: '// Write your code here\n',
              solution_code: '// Solution code here\n'
            };
          }
        }
      });
      previousLanguages.forEach(langId => {
        if (!newLanguages.includes(langId)) {
          delete currentTemplates[langId];
        }
      });
      setFormData(prev => ({
        ...prev,
        programming_details: {
          ...prev.programming_details,
          languages: value,
          code_templates: currentTemplates
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        programming_details: {
          ...prev.programming_details,
          [field]: value
        }
      }));
    }
  };
  const handleCodeTemplateChange = (languageId, field, value) => {
    setFormData(prev => ({
      ...prev,
      programming_details: {
        ...prev.programming_details,
        code_templates: {
          ...prev.programming_details.code_templates,
          [languageId]: {
            ...prev.programming_details.code_templates[languageId],
            [field]: value
          }
        }
      }
    }));
  };
  const toggleTemplateExpand = languageId => {
    setExpandedTemplates(prev => ({
      ...prev,
      [languageId]: !prev[languageId]
    }));
  };
  const resetTemplateToDefault = languageId => {
    const langKey = getLanguageKey(languageId);
    if (langKey && DEFAULT_CODE_TEMPLATES[langKey]) {
      handleCodeTemplateChange(languageId, 'template_code', DEFAULT_CODE_TEMPLATES[langKey].template);
      handleCodeTemplateChange(languageId, 'solution_code', DEFAULT_CODE_TEMPLATES[langKey].solution);
    }
  };
  const handleTypeSelect = typeId => {
    handleChange('question_type_id', typeId);
    setStep(2);
  };
  const addOption = () => {
    setOptions(prev => [...prev, {
      text: '',
      is_correct: false,
      order: prev.length,
      explanation: ''
    }]);
  };
  const removeOption = index => {
    if (options.length <= 2) {
      toast.error('Minimum 2 options required');
      return;
    }
    setOptions(prev => prev.filter((_, i) => i !== index).map((opt, i) => ({
      ...opt,
      order: i
    })));
  };
  const updateOption = (index, field, value) => {
    setOptions(prev => prev.map((opt, i) => {
      if (i === index) {
        if (field === 'is_correct' && value && getSelectedTypeName() === 'MCQ') {
          return {
            ...opt,
            [field]: value
          };
        }
        return {
          ...opt,
          [field]: value
        };
      }
      if (field === 'is_correct' && value && getSelectedTypeName() === 'MCQ') {
        return {
          ...opt,
          is_correct: false
        };
      }
      return opt;
    }));
  };
  const openBulkUploadModal = type => {
    setBulkUploadType(type);
    setBulkUploadFile(null);
    setBulkUploadResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setShowBulkUploadModal(true);
  };
  const closeBulkUploadModal = () => {
    const createdAny = bulkUploadResult?.created > 0;
    setShowBulkUploadModal(false);
    setBulkUploadFile(null);
    setBulkUploadResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (createdAny) {
      navigate(getBackPath());
    }
  };
  const handleDownloadTemplate = async (type = 'mcq') => {
    const endpoint = type === 'programming' ? API_ENDPOINTS.QUESTIONS.BULK_PROGRAMMING_TEMPLATE : API_ENDPOINTS.QUESTIONS.BULK_MCQ_TEMPLATE;
    const fileName = type === 'programming' ? 'programming_bulk_upload_template.xlsx' : 'mcq_bulk_upload_template.xlsx';
    try {
      const response = await fetch(`${apiBaseUrl}${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        }
      });
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        toast.success('Template downloaded successfully');
      } else {
        toast.error('Failed to download template');
      }
    } catch (error) {
      console.error('Error downloading template:', error);
      toast.error('Failed to download template');
    }
  };
  const handleBulkUpload = async e => {
    e.preventDefault();
    if (!bulkUploadFile) {
      toast.error('Please select an Excel file');
      return;
    }
    setBulkUploadLoading(true);
    setBulkUploadResult(null);
    try {
      const endpoint = bulkUploadType === 'programming' ? API_ENDPOINTS.QUESTIONS.BULK_PROGRAMMING_UPLOAD : API_ENDPOINTS.QUESTIONS.BULK_MCQ_UPLOAD;
      const { response, data } = await uploadSpreadsheet({ file: bulkUploadFile, purpose: bulkUploadType, endpoint, apiBaseUrl, accessToken: accessToken || localStorage.getItem('accessToken') });
      if (response.ok) {
        setBulkUploadResult({
          success: data.created > 0,
          created: data.created || 0,
          errors: data.errors,
          createdQuestions: data.createdQuestions
        });
        if (data.created > 0) {
          toast.success(`Successfully created ${data.created} question(s)`);
        } else {
          toast.error('No questions were created. Please review the errors below.');
        }
      } else {
        setBulkUploadResult({
          success: false,
          error: data.error || 'Failed to upload questions'
        });
        toast.error(data.error || 'Failed to upload questions');
      }
    } catch (error) {
      console.error('Error uploading questions:', error);
      setBulkUploadResult({
        success: false,
        error: error.message || 'Failed to upload questions'
      });
      toast.error(error.message || 'Failed to upload questions');
    } finally {
      setBulkUploadLoading(false);
    }
  };
  const handleSubmit = async e => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Question name is required');
      return;
    }
    if (!formData.question_type_id) {
      toast.error('Question type is required');
      return;
    }
    if (isProgramming() && formData.programming_details.languages.length === 0) {
      toast.error('Please select at least one programming language');
      return;
    }
    if (isMCQ()) {
      const hasCorrectAnswer = options.some(opt => opt.is_correct);
      const hasEmptyOption = options.some(opt => !opt.text.trim());
      if (hasEmptyOption) {
        toast.error('All options must have text');
        return;
      }
      if (!hasCorrectAnswer) {
        toast.error('Please mark at least one correct answer');
        return;
      }
    }
    try {
      setSaving(true);
      const url = isEditing ? `${apiBaseUrl}${API_ENDPOINTS.QUESTIONS.UPDATE(id)}` : `${apiBaseUrl}${API_ENDPOINTS.QUESTIONS.CREATE}`;
      const payload = {
        ...formData
      };
      if (!isProgramming()) {
        delete payload.programming_details;
      }
      if (isMCQ()) {
        payload.options = options;
      }
      const response = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken || localStorage.getItem('accessToken')}`
        },
        body: JSON.stringify(payload)
      });
      if (response.ok) {
        const data = await response.json();
        toast.success(isEditing ? 'Question updated successfully' : 'Question created successfully');
        if (isProgramming() && data.programmingQuestion && !returnTo) {
          navigate(`/admin/questions/list/${data.question.id}`);
        } else {
          navigate(getBackPath());
        }
      } else {
        const data = await response.json();
        toast.error(data.error || 'Failed to save question');
      }
    } catch (error) {
      console.error('Save question error:', error);
      toast.error('Failed to save question');
    } finally {
      setSaving(false);
    }
  };
  if (loading) {
    return <PageContent className="question-form-page" view="QuestionForm">
        <div className="loading-state">Loading question...</div>
      </PageContent>;
  }
  return <PageContent className="question-form-page" view="QuestionForm" title={isEditing ? "Edit Question" : "Create Question"} backAction={<ActionButton variant="secondary" type="button" className="btn-secondary back-btn" onClick={() => navigate(getBackPath())}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            {returnTo ? 'Back to Assessment' : 'Back to Questions'}
          </ActionButton>}>


      {}
      {step === 1 && !isEditing && <Panel className="form-card type-selection-card">
          <h2>Select Question Type</h2>
          <p>Choose the type of question you want to create</p>
          <div className="type-cards">
            {masterData.questionTypes.map(type => <ActionButton variant="secondary" key={type.id} type="button" className="type-card" onClick={() => handleTypeSelect(type.id)}>
                <div className="type-icon">
                  {type.name === 'MCQ' && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M9 12l2 2 4-4" />
                    </svg>}
                  {type.name === 'Multi Select' && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="7" height="7" rx="1" />
                      <rect x="14" y="3" width="7" height="7" rx="1" />
                      <rect x="3" y="14" width="7" height="7" rx="1" />
                      <rect x="14" y="14" width="7" height="7" rx="1" />
                      <path d="M5 6l2 2 3-3" />
                      <path d="M16 6l2 2 3-3" />
                    </svg>}
                  {type.name === 'Programming' && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="16 18 22 12 16 6" />
                      <polyline points="8 6 2 12 8 18" />
                    </svg>}
                </div>
                <span className="type-name">{type.name}</span>
                <span className="type-desc">{type.description}</span>
              </ActionButton>)}
          </div>
        </Panel>}

      {}
      {step >= 2 && <form className="question-edit-form" onSubmit={handleSubmit}>
          {}
          {(isProgramming() || isMCQ()) && <nav className="form-tabs question-step-tabs" aria-label="Question editing steps">
              <button type="button" aria-current={step === 2 ? "step" : undefined} className={`form-tab ${step === 2 ? 'active' : ''}`} onClick={e => {
          e.preventDefault();
          setStep(2);
        }}>
                Basic Details
              </button>
              {isProgramming() && <button type="button" aria-current={step === 3 ? "step" : undefined} className={`form-tab ${step === 3 ? 'active' : ''}`} onClick={e => {
          e.preventDefault();
          setStep(3);
        }}>
                  Programming Details
                </button>}
              {isMCQ() && <button type="button" aria-current={step === 3 ? "step" : undefined} className={`form-tab ${step === 3 ? 'active' : ''}`} onClick={e => {
          e.preventDefault();
          setStep(3);
        }}>
                  Answer Options ({options.length})
                </button>}
            </nav>}

          {}
          {step === 2 && <Panel className="form-card">
              {}
              {isMCQ() && !isEditing && <Panel className="form-section bulk-upload-section">
                  <div className="bulk-upload-card">
                    <div className="bulk-upload-header">
                      <h3>Bulk Upload MCQ Questions</h3>
                      <p>Upload multiple MCQ questions at once using an Excel template</p>
                    </div>
                    <div className="bulk-upload-actions">
                      <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => handleDownloadTemplate('mcq')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="7 10 12 15 17 10"></polyline>
                          <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                        Download Template
                      </ActionButton>
                      <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => openBulkUploadModal('mcq')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="17 8 12 3 7 8"></polyline>
                          <line x1="12" y1="3" x2="12" y2="15"></line>
                        </svg>
                        Bulk Upload
                      </ActionButton>
                    </div>
                    <div className="bulk-upload-divider">
                      <span>OR</span>
                    </div>
                  </div>
                </Panel>}

              {}
              {isProgramming() && !isEditing && <Panel className="form-section bulk-upload-section">
                  <div className="bulk-upload-card">
                    <div className="bulk-upload-header">
                      <h3>Bulk Upload Programming Questions</h3>
                      <p>Upload multiple programming questions at once using an Excel template</p>
                    </div>
                    <div className="bulk-upload-actions">
                      <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => handleDownloadTemplate('programming')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="7 10 12 15 17 10"></polyline>
                          <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                        Download Template
                      </ActionButton>
                      <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => openBulkUploadModal('programming')}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="17 8 12 3 7 8"></polyline>
                          <line x1="12" y1="3" x2="12" y2="15"></line>
                        </svg>
                        Bulk Upload
                      </ActionButton>
                    </div>
                    <div className="bulk-upload-divider">
                      <span>OR</span>
                    </div>
                  </div>
                </Panel>}

              <Panel className="form-section">
                <h2>Basic Information</h2>

                <FieldGroup className="form-group">
                  <label>Question Title <span className="required">*</span></label>
                  <input type="text" value={formData.name} onChange={e => handleChange('name', e.target.value)} placeholder="Enter question title" className="form-input" />
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>Question Description / Body</label>
                  <RichTextEditor value={formData.description} onChange={value => handleChange('description', value)} placeholder="Enter the question description or problem statement..." minHeight={200} />
                </FieldGroup>
              </Panel>

              <Panel className="form-section">
                <h2>Classification</h2>

                <FieldRow className="form-row form-row-3">
                  <FieldGroup className="form-group">
                    <Dropdown label="Level" options={masterData.levels} value={formData.level_id} onChange={value => handleChange('level_id', value)} placeholder="Select level" />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <Dropdown label="Category" options={masterData.categories} value={formData.category_id} onChange={value => handleChange('category_id', value)} placeholder="Select category" searchable />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <Dropdown label="Status" options={masterData.statuses} value={formData.status_id} onChange={value => handleChange('status_id', value)} placeholder="Select status" required />
                  </FieldGroup>
                </FieldRow>

                <FieldRow className="form-row">
                  <FieldGroup className="form-group">
                    <Dropdown label="Question Bank" options={questionBanks} value={formData.question_bank_id} onChange={value => handleChange('question_bank_id', value)} placeholder="Select question bank (optional)" searchable />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <Dropdown label="Tags" options={masterData.tags} value={formData.tags} onChange={value => handleChange('tags', value)} placeholder="Select tags" multiple searchable onCreateNew={handleCreateNewTag} renderOption={tag => <span className="tag-option">
                          <span className="tag-color" style={{
                  backgroundColor: tag.color || '#6366f1'
                }} />
                          {tag.name}
                        </span>} />
                  </FieldGroup>
                </FieldRow>
              </Panel>

              <Panel className="form-section">
                <h2>Scoring & Time</h2>

                <FieldRow className="form-row form-row-3">
                  <FieldGroup className="form-group">
                    <label>Points</label>
                    <input type="number" value={formData.points} onChange={e => handleChange('points', parseInt(e.target.value) || 0)} className="form-input" min={0} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Negative Marks</label>
                    <input type="number" value={formData.negative_marks} onChange={e => handleChange('negative_marks', parseInt(e.target.value) || 0)} className="form-input" min={0} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Time to Solve (seconds)</label>
                    <input type="number" value={formData.time_to_solve || ''} onChange={e => handleChange('time_to_solve', e.target.value ? parseInt(e.target.value) : null)} placeholder="Optional" className="form-input" min={0} />
                  </FieldGroup>
                </FieldRow>
              </Panel>

              <Panel className="form-section">
                <h2>Additional Information</h2>

                <FieldGroup className="form-group">
                  <label>Explanation (shown after answering)</label>
                  <textarea value={formData.explanation} onChange={e => handleChange('explanation', e.target.value)} placeholder="Explain the correct answer..." className="form-input" rows={4} />
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>Hint</label>
                  <input type="text" value={formData.hint} onChange={e => handleChange('hint', e.target.value)} placeholder="Optional hint for users" className="form-input" />
                </FieldGroup>

                <FieldGroup className="form-group toggle-group">
                  <Toggle checked={formData.active} onChange={checked => handleChange('active', checked)} label="Active" />
                </FieldGroup>
              </Panel>
            </Panel>}

          {}
          {step === 3 && isProgramming() && <Panel className="form-card">
              <Panel className="form-section">
                <h2>Programming Configuration</h2>

                <FieldGroup className="form-group">
                  <Dropdown label="Allowed Languages" options={masterData.languages} value={formData.programming_details.languages} onChange={value => handleProgrammingChange('languages', value)} placeholder="Select allowed languages" multiple searchable required />
                </FieldGroup>

                <FieldRow className="form-row form-row-3">
                  <FieldGroup className="form-group">
                    <label>Time Limit (seconds)</label>
                    <input type="number" value={formData.programming_details.time_limit || ''} onChange={e => handleProgrammingChange('time_limit', e.target.value ? parseInt(e.target.value) : null)} placeholder="e.g., 5" className="form-input" min={1} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Memory Limit (MB)</label>
                    <input type="number" value={formData.programming_details.memory_limit || ''} onChange={e => handleProgrammingChange('memory_limit', e.target.value ? parseInt(e.target.value) : null)} placeholder="e.g., 256" className="form-input" min={1} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Pass Threshold (%)</label>
                    <input type="number" value={formData.programming_details.threshold ?? ''} onChange={e => handleProgrammingChange('threshold', e.target.value ? parseInt(e.target.value) : null)} placeholder="e.g., 70" className="form-input" min={0} max={100} />
                  </FieldGroup>
                </FieldRow>

                <FieldRow className="form-row">
                  <FieldGroup className="form-group">
                    <label>Max Submissions</label>
                    <input type="number" value={formData.programming_details.no_of_submission_allowed || ''} onChange={e => handleProgrammingChange('no_of_submission_allowed', e.target.value ? parseInt(e.target.value) : null)} placeholder="Leave empty for unlimited" className="form-input" min={1} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Min Test Cases to Pass</label>
                    <input type="number" value={formData.programming_details.no_of_testcase_to_be_passed ?? ''} onChange={e => handleProgrammingChange('no_of_testcase_to_be_passed', e.target.value ? parseInt(e.target.value) : null)} placeholder="Leave empty for all" className="form-input" min={0} />
                  </FieldGroup>
                </FieldRow>
              </Panel>

              <Panel className="form-section">
                <h2>Sample I/O & Constraints</h2>

                <FieldGroup className="form-group">
                  <label>Constraints</label>
                  <textarea value={formData.programming_details.constraints} onChange={e => handleProgrammingChange('constraints', e.target.value)} placeholder="Input constraints (e.g., 1 ≤ N ≤ 10^5)" className="form-input" rows={3} />
                </FieldGroup>

                <FieldRow className="form-row">
                  <FieldGroup className="form-group">
                    <label>Sample Input</label>
                    <textarea value={formData.programming_details.sample_input} onChange={e => handleProgrammingChange('sample_input', e.target.value)} placeholder="Sample input for users" className="form-input code-input" rows={5} />
                  </FieldGroup>

                  <FieldGroup className="form-group">
                    <label>Sample Output</label>
                    <textarea value={formData.programming_details.sample_output} onChange={e => handleProgrammingChange('sample_output', e.target.value)} placeholder="Expected output for sample input" className="form-input code-input" rows={5} />
                  </FieldGroup>
                </FieldRow>
              </Panel>

              {}
              <Panel className="form-section">
                <h2>Code Templates (Starter Code)</h2>
                <p className="section-hint">
                  Define starter code templates for each selected language. These will be shown to users when they start coding.
                </p>

                {formData.programming_details.languages.length === 0 ? <div className="empty-templates-message">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="16 18 22 12 16 6" />
                      <polyline points="8 6 2 12 8 18" />
                    </svg>
                    <p>Select languages above to configure code templates</p>
                  </div> : <div className="code-templates-list">
                    {formData.programming_details.languages.map(langId => {
              const langName = getLanguageName(langId);
              const langKey = getLanguageKey(langId);
              const template = formData.programming_details.code_templates[langId] || {};
              const isExpanded = expandedTemplates[langId];
              return <div key={langId} className={`code-template-item ${isExpanded ? 'expanded' : ''}`}>
                          <div className="template-header" onClick={() => toggleTemplateExpand(langId)}>
                            <div className="template-info">
                              <span className="template-language">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="16 18 22 12 16 6" />
                                  <polyline points="8 6 2 12 8 18" />
                                </svg>
                                <button type="button" className="cz-disclosure-title" aria-expanded={Boolean(isExpanded)} onClick={event => { event.stopPropagation(); toggleTemplateExpand(langId) }}>{langName}</button>
                              </span>
                              <span className="template-status">
                                {template.template_code ? 'Template configured' : 'No template'}
                              </span>
                            </div>
                            <div className="template-actions">
                              {DEFAULT_CODE_TEMPLATES[langKey] && <ActionButton variant="secondary" type="button" className="btn-reset" onClick={e => {
                      e.stopPropagation();
                      resetTemplateToDefault(langId);
                    }} title="Reset to default template">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                                    <path d="M21 3v5h-5" />
                                    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                                    <path d="M3 21v-5h5" />
                                  </svg>
                                </ActionButton>}
                              <svg className={`expand-icon ${isExpanded ? 'expanded' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="6 9 12 15 18 9" />
                              </svg>
                            </div>
                          </div>

                          {isExpanded && <div className="template-content">
                              <FieldGroup className="form-group">
                                <label>Starter Code (shown to users)</label>
                                <textarea value={template.template_code || ''} onChange={e => handleCodeTemplateChange(langId, 'template_code', e.target.value)} placeholder={`Enter starter code for ${langName}...`} className="form-input code-input" rows={12} />
                              </FieldGroup>
                              <FieldGroup className="form-group">
                                <label>Solution Code (for reference, not shown to users)</label>
                                <textarea value={template.solution_code || ''} onChange={e => handleCodeTemplateChange(langId, 'solution_code', e.target.value)} placeholder={`Enter solution code for ${langName}...`} className="form-input code-input" rows={12} />
                              </FieldGroup>
                            </div>}
                        </div>;
            })}
                  </div>}
              </Panel>
            </Panel>}

          {}
          {step === 3 && isMCQ() && <Panel className="form-card">
              <Panel className="form-section">
                <div className="section-header">
                  <h2>Answer Options</h2>
                  <ActionButton variant="secondary" type="button" className="btn-secondary btn-sm" onClick={addOption}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    Add Option
                  </ActionButton>
                </div>

                <p className="section-hint">
                  {getSelectedTypeName() === 'MCQ' ? 'Select one correct answer' : 'Select one or more correct answers'}
                </p>

                <div className="options-list">
                  {options.map((option, index) => <div key={index} className={`option-item ${option.is_correct ? 'correct' : ''}`}>
                      <div className="option-header">
                        <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                        <div className="option-correct-toggle">
                          <Toggle checked={option.is_correct} onChange={checked => updateOption(index, 'is_correct', checked)} label="Correct" size="small" />
                        </div>
                        {options.length > 2 && <button type="button" className="option-remove" onClick={() => removeOption(index)} title="Remove option">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>}
                      </div>
                      <div className="option-content">
                        <textarea value={option.text} onChange={e => updateOption(index, 'text', e.target.value)} placeholder={`Enter option ${String.fromCharCode(65 + index)}...`} className="form-input" rows={3} />
                      </div>
                      <div className="option-explanation">
                        <input type="text" value={option.explanation} onChange={e => updateOption(index, 'explanation', e.target.value)} placeholder="Explanation (optional) - why this is correct/wrong" className="form-input" />
                      </div>
                    </div>)}
                </div>
              </Panel>
            </Panel>}

          {}
          <div className="form-actions-bar">
            {step > 2 && <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={e => {
          e.preventDefault();
          setStep(step - 1);
        }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                Previous
              </ActionButton>}
            <div className="actions-right">
              <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => navigate(getBackPath())}>
                Cancel
              </ActionButton>

              {(isProgramming() || isMCQ()) && step === 2 ? <ActionButton variant="primary" type="button" className="btn-primary" onClick={e => {
            e.preventDefault();
            e.stopPropagation();
            setStep(3);
          }}>
                  Next: {isProgramming() ? 'Programming Details' : 'Options'}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </ActionButton> : <ActionButton variant="primary" type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : isEditing ? 'Update Question' : 'Create Question'}
                </ActionButton>}
            </div>
          </div>
        </form>}

      {}
      {<DialogLayer open={Boolean(showBulkUploadModal)} className="modal-overlay" onClick={closeBulkUploadModal}>{Boolean(showBulkUploadModal) ? <>
          <DialogSurface className="modal-content bulk-upload-modal" onClick={e => e.stopPropagation()}>
            <h2>{bulkUploadType === 'programming' ? 'Bulk Upload Programming Questions' : 'Bulk Upload MCQ Questions'}</h2>

            <div className="bulk-upload-info">
              {bulkUploadType === 'programming' ? <>
                  <p>Upload programming questions using the Excel template. The template includes columns for question title, description, allowed languages, limits, constraints, sample I/O, test cases, and other metadata.</p>
                  <p style={{
              marginTop: 'var(--spacing-sm)',
              fontSize: '0.875rem',
              color: 'var(--text-secondary)'
            }}>
                    <strong>Note:</strong> Languages are required (comma-separated, e.g. "Python, Java") and must match existing languages. Test cases can be provided in the Test Case columns.
                  </p>
                </> : <>
                  <p>Upload MCQ questions using the Excel template. The template includes columns for question title, description, options (A, B, C, D), correct answer, and other metadata.</p>
                  <p style={{
              marginTop: 'var(--spacing-sm)',
              fontSize: '0.875rem',
              color: 'var(--text-secondary)'
            }}>
                    <strong>Note:</strong> Correct Answer must be A, B, C, or D. All four options are required.
                  </p>
                </>}
            </div>

            <form onSubmit={handleBulkUpload}>
              <FieldGroup className="form-group">
                <label>Upload Excel File *</label>
                <div className="file-input-wrapper">
                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={e => { setBulkUploadFile(e.target.files[0] || null); setBulkUploadResult(null); }} hidden tabIndex={-1} />
                  <ActionButton variant="secondary" type="button" className="file-input-button" onClick={() => fileInputRef.current?.click()}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                      <polyline points="17 8 12 3 7 8"></polyline>
                      <line x1="12" y1="3" x2="12" y2="15"></line>
                    </svg>
                    {bulkUploadFile ? bulkUploadFile.name : 'Choose File'}
                  </ActionButton>
                </div>
                {bulkUploadFile && <div className="file-input-label">Selected: {bulkUploadFile.name}</div>}
              </FieldGroup>

              {bulkUploadResult && <div className={`bulk-upload-result ${bulkUploadResult.success ? 'success' : 'error'}`}>
                  <ActionButton variant="secondary" className="bulk-upload-close" onClick={() => setBulkUploadResult(null)} title="Close">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </ActionButton>
                  {bulkUploadResult.error ? <p>✗ {bulkUploadResult.error}</p> : <>
                      <p>
                        {bulkUploadResult.created > 0 ? '✓' : '✗'} {bulkUploadResult.created > 0 ? `Successfully created ${bulkUploadResult.created} question(s)` : 'No questions were created'}
                      </p>
                      {bulkUploadResult.errors && bulkUploadResult.errors.length > 0 && <div className="bulk-upload-errors">
                          <p>Errors ({bulkUploadResult.errors.length}):</p>
                          <ul>
                            {bulkUploadResult.errors.slice(0, 10).map((error, idx) => <li key={idx}>Row {error.row}: {error.error}</li>)}
                            {bulkUploadResult.errors.length > 10 && <li>... and {bulkUploadResult.errors.length - 10} more errors</li>}
                          </ul>
                        </div>}
                    </>}
                </div>}

              <div className="modal-actions">
                <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={closeBulkUploadModal}>
                  {bulkUploadResult?.created > 0 ? 'Done' : 'Cancel'}
                </ActionButton>
                <ActionButton variant="primary" type="submit" className="btn-primary" disabled={bulkUploadLoading || !bulkUploadFile || bulkUploadResult?.success}>
                  {bulkUploadLoading ? 'Uploading...' : 'Upload Questions'}
                </ActionButton>
              </div>
            </form>
          </DialogSurface>
        </> : null}</DialogLayer>}
    </PageContent>;
}
export default QuestionForm;
