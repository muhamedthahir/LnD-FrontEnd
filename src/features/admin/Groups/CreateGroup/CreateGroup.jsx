import useOwnInstitution from '../../useOwnInstitution';
import ValidationSummary, { focusFirstInvalidField } from '../../../../design/ValidationSummary';
import { PageContent, ActionButton, Panel, FieldGroup } from "../../../../design/Primitives";
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import StudentRoster from '../../../../components/StudentRoster';
import { useApi } from '../../../../contexts/ApiContext';
import { API_ENDPOINTS, SUCCESS_MESSAGES, ERROR_MESSAGES, VALIDATION_MESSAGES } from "../../../../constants/constants.js";
import ThemedSelect from '../../../../components/ThemedSelect/ThemedSelect';
function CreateGroup() {
  const ownInstitution = useOwnInstitution();
  const navigate = useNavigate();
  const {
    id
  } = useParams();
  const isEditing = Boolean(id);
  const [createdGroupId, setCreatedGroupId] = useState(null);
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const [institutions, setInstitutions] = useState([]);
  const [formPage, setFormPage] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    college_name: ownInstitution ?? '',
    degree: '',
    department: '',
    passout_year: ''
  });
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState('');
  const [availableStudents, setAvailableStudents] = useState([]);
  const [groupStudents, setGroupStudents] = useState([]);
  const [initialMemberIds, setInitialMemberIds] = useState([]);
  const [loadedCollege, setLoadedCollege] = useState(null);
  const [loading, setLoading] = useState(false);
  const saving = loading && formPage === 2;
  useEffect(() => {
    if (!saving) return;
    const warnOnExit = event => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warnOnExit);
    return () => window.removeEventListener('beforeunload', warnOnExit);
  }, [saving]);
  const exitEditor = () => {
    if (saving) return;
    if (createdGroupId && !window.confirm('The group was created, but membership was not confirmed. Leave without retrying?')) return;
    navigate('/admin/groups');
  };
  const [pageLoading, setPageLoading] = useState(isEditing);
  const [catalogDepartments, setCatalogDepartments] = useState([]);
  const [catalogDegrees, setCatalogDegrees] = useState([]);
  const authHeaders = () => ({
    'Content-Type': 'application/json',
    ...((accessToken || localStorage.getItem('accessToken')) && {
      Authorization: `Bearer ${accessToken || localStorage.getItem('accessToken')}`
    })
  });
  useEffect(() => {
    fetchInstitutions();
  }, [apiBaseUrl, accessToken]);
  useEffect(() => {
    if (!apiBaseUrl) return;
    const loadCatalog = async () => {
      try {
        const [dRes, gRes] = await Promise.all([fetch(`${apiBaseUrl}${API_ENDPOINTS.MASTER_DATA.DEPARTMENTS}`, {
          headers: authHeaders()
        }), fetch(`${apiBaseUrl}${API_ENDPOINTS.MASTER_DATA.DEGREES}`, {
          headers: authHeaders()
        })]);
        if (dRes.ok) {
          const data = await dRes.json();
          setCatalogDepartments(data.departments || []);
        }
        if (gRes.ok) {
          const data = await gRes.json();
          setCatalogDegrees(data.degrees || []);
        }
      } catch (e) {
        console.error('Failed to load department/degree catalog:', e);
      }
    };
    loadCatalog();
  }, [apiBaseUrl, accessToken]);
  useEffect(() => {
    if (!isEditing || !id || !apiBaseUrl) return;
    const loadGroup = async () => {
      try {
        setPageLoading(true);
        const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.GROUPS.EDIT_DATA(id)}`, {
          headers: authHeaders()
        });
        if (!response.ok) {
          toast.error(ERROR_MESSAGES.GROUP_FETCH_FAILED);
          navigate('/admin/groups');
          return;
        }
        const data = await response.json();
        const group = data.group;
        setFormData({
          name: group.name || '',
          college_name: group.college_name || '',
          degree: group.degree || '',
          department: group.department || '',
          passout_year: group.passout_year || ''
        });
        setGroupStudents(data.members || []);
        setAvailableStudents([...(data.members || []), ...(data.availableUsers || [])]);
        setInitialMemberIds((data.members || []).map(m => m.id));
      } catch (error) {
        console.error('Error loading group:', error);
        toast.error(ERROR_MESSAGES.GROUP_FETCH_FAILED);
        navigate('/admin/groups');
      } finally {
        setPageLoading(false);
      }
    };
    loadGroup();
  }, [id, isEditing, apiBaseUrl, accessToken, navigate]);
  const fetchInstitutions = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.INSTITUTIONS.ALL}`, {
        headers: authHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        setInstitutions((data.institutions || []).map(inst => typeof inst === 'string' ? {
          id: inst,
          name: inst
        } : {
          id: inst.id,
          name: inst.name
        }));
      }
    } catch (error) {
      console.error('Error fetching institutions:', error);
    }
  };
  const fetchStudentsForCollege = async collegeName => {
    const users = [];
    let total;
    do {
      const params = new URLSearchParams({ college: collegeName, limit: 1000, offset: users.length });
      const response = await fetch(apiBaseUrl + API_ENDPOINTS.USERS.LIST + '?' + params, { headers: authHeaders() });
      if (!response.ok) throw new Error('Unable to load students');
      const data = await response.json();
      users.push(...data.users);
      total = Number(data.total);
      if (!data.users.length && users.length < total) throw new Error('Incomplete roster');
    } while (users.length < total);
    setAvailableStudents(users.filter(u => u.role === 'student'));
    setGroupStudents([]);
    setLoadedCollege(collegeName);
  };
  const handleChange = e => {
    if (loading) return;
    const {
      name,
      value
    } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name || !formData.name.trim()) {
      newErrors.name = VALIDATION_MESSAGES.GROUP_NAME_REQUIRED || 'Group name is required';
    }
    if (!formData.college_name || !formData.college_name.trim()) {
      newErrors.college_name = VALIDATION_MESSAGES.GROUP_COLLEGE_REQUIRED || 'College name is required';
    }
    setErrors(newErrors);
    if (Object.keys(newErrors).length) {
      return false;
    }
    return true;
  };
  const handleNextPage = async e => {
    if (!validateForm()) { const form = e.currentTarget; requestAnimationFrame(() => focusFirstInvalidField(form)); return; }
    setSaveError('');
    if (!isEditing && loadedCollege !== formData.college_name) {
      setLoading(true);
      try {
        await fetchStudentsForCollege(formData.college_name);
      } catch {
        setSaveError('Could not load the student list. Please try again.');
        return;
      } finally {
        setLoading(false);
      }
    }
    setFormPage(2);
  };
  const handleSubmit = async e => {
    e.preventDefault();
    if (loading) return;
    if (formPage === 1) {
      handleNextPage(e);
      return;
    }
    setSaveError('');
    if (!validateForm() || (!isEditing && loadedCollege !== formData.college_name)) {
      setFormPage(1);
      return;
    }
    setLoading(true);
    let detailsSaved = false;
    try {
      let groupId = id || createdGroupId;
      if (isEditing || createdGroupId) {
        const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.GROUPS.UPDATE(groupId)}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify(formData)
        });
        if (!response.ok) {
          const data = await response.json();
          toast.error(data.error || ERROR_MESSAGES.GROUP_UPDATE_FAILED);
          return;
        }
      } else {
        const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.GROUPS.CREATE}`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(formData)
        });
        if (!response.ok) {
          const data = await response.json();
          toast.error(data.error || ERROR_MESSAGES.GROUP_CREATE_FAILED);
          return;
        }
        const data = await response.json();
        groupId = data.group.id;
        setCreatedGroupId(groupId);
      }
      detailsSaved = true;
      const previousMemberIds = isEditing ? initialMemberIds : [];
      const currentMemberIds = groupStudents.map(s => s.id);
      const addUserIds = currentMemberIds.filter(sid => !previousMemberIds.includes(sid));
      const removeUserIds = previousMemberIds.filter(sid => !currentMemberIds.includes(sid));
      if (addUserIds.length > 0 || removeUserIds.length > 0) {
        const memberResponse = await fetch(`${apiBaseUrl}${API_ENDPOINTS.GROUPS.ADD_MEMBERS(groupId)}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({
            addUserIds,
            removeUserIds
          })
        });
        if (!memberResponse.ok) throw new Error(`Membership update failed (${memberResponse.status})`);
      }
      toast.success(isEditing ? SUCCESS_MESSAGES.GROUP_UPDATED : SUCCESS_MESSAGES.GROUP_CREATED);
      navigate('/admin/groups');
    } catch (error) {
      console.error('Error saving group:', error);
      if (detailsSaved) {
        setSaveError('Group details saved, but student membership could not be updated. Please retry.');
      } else {
        toast.error(isEditing || createdGroupId ? ERROR_MESSAGES.GROUP_UPDATE_FAILED : ERROR_MESSAGES.GROUP_CREATE_FAILED);
      }
    } finally {
      setLoading(false);
    }
  };
  if (pageLoading) {
    return <PageContent className="create-page" view="CreateGroup">

        <div className="create-page-content">Loading group…</div>
      </PageContent>;
  }
  return <PageContent className="create-page" view="CreateGroup" backAction={<ActionButton variant="secondary" className="btn-back" type="button" disabled={saving} onClick={exitEditor}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          Back to groups
        </ActionButton>}>


      <div className="create-page-content">
        <form onSubmit={handleSubmit} className="create-form">
          <ol className="group-steps" aria-label="Group setup">
            <li aria-current={formPage === 1 ? 'step' : undefined}>Group details</li>
            <li aria-current={formPage === 2 ? 'step' : undefined}>Student membership</li>
          </ol>
          <ValidationSummary errors={errors} />
          {saveError && <p className="cz-validation-summary" role="alert">{saveError}</p>}
          {formPage === 1 ? <>
              <Panel className="form-section">


                <FieldGroup className="form-group">
                  <label>
                    Group Name <span className="required">*</span>
                  </label>
                  <input type="text" name="name" disabled={loading} value={formData.name} onChange={handleChange} className={errors.name ? 'error' : ''} placeholder="e.g., CSE 2024 Batch A" />
                  {errors.name && <span className="error-text">{errors.name}</span>}
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>
                    College Name <span className="required">*</span>
                  </label>
                  {ownInstitution !== null ? <input aria-label="Institution" readOnly value={ownInstitution} /> : <select name="college_name" value={formData.college_name} onChange={handleChange} className={errors.college_name ? 'error' : ''} disabled={isEditing || loading || Boolean(createdGroupId)}>
                    <option value="">Select College</option>
                    {institutions.map(inst => <option key={inst.id || inst.name} value={inst.name}>
                        {inst.name}
                      </option>)}
                  </select>}
                  {errors.college_name && <span className="error-text">{errors.college_name}</span>}
                  {isEditing && <span className="info-text">College cannot be changed in edit mode</span>}
                  {institutions.length === 0 && <small className="help-inline">No institutions available. Please create an institution first.</small>}
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>Degree</label>
                  <ThemedSelect name="degree" disabled={loading} value={formData.degree || ''} onChange={handleChange} className="user-styled-select" options={[{
                value: '',
                label: 'Select Degree (optional)'
              }, ...(formData.degree && !catalogDegrees.some(d => d.name === formData.degree) ? [{
                value: formData.degree,
                label: `${formData.degree} (current)`
              }] : []), ...catalogDegrees.map(d => ({
                value: d.name,
                label: d.name
              }))]} />
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>Department</label>
                  <ThemedSelect name="department" disabled={loading} value={formData.department || ''} onChange={handleChange} className="user-styled-select" options={[{
                value: '',
                label: 'Select Department (optional)'
              }, ...(formData.department && !catalogDepartments.some(d => d.name === formData.department) ? [{
                value: formData.department,
                label: `${formData.department} (current)`
              }] : []), ...catalogDepartments.map(d => ({
                value: d.name,
                label: d.name
              }))]} />
                </FieldGroup>

                <FieldGroup className="form-group">
                  <label>Graduation year</label>
                  <input type="number" name="passout_year" disabled={loading} value={formData.passout_year} onChange={handleChange} placeholder="e.g., 2024" min="2000" max="2100" />
                </FieldGroup>
              </Panel>

              <div className="form-actions">
                <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={exitEditor}>
                  Cancel
                </ActionButton>
                <ActionButton variant="primary" type="submit" className="btn-primary" disabled={loading}>
                  {loading ? "Loading students…" : "Next"}
                </ActionButton>
              </div>
            </> : <>
              <StudentRoster students={availableStudents} members={groupStudents} onChange={setGroupStudents}
                name={formData.name} college={formData.college_name} department={formData.department} busy={loading} />
              <div className="form-actions roster-save">
                <strong>{groupStudents.length} selected</strong>
                <ActionButton variant="secondary" type="button" className="btn-secondary" disabled={loading} onClick={() => setFormPage(1)}>
                  Edit details
                </ActionButton>
                <ActionButton variant="primary" type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Saving...' : createdGroupId ? 'Retry save' : isEditing ? 'Update Group' : 'Create Group'}
                </ActionButton>
              </div>
            </>}
        </form>
      </div>
    </PageContent>;
}
export default CreateGroup;
