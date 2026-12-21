import useOwnInstitution from '../../useOwnInstitution';
import ValidationSummary, { focusFirstInvalidField } from '../../../../design/ValidationSummary';
import { ActionButton, Panel, FieldGroup, PageContent } from "../../../../design/Primitives";
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useApi } from '../../../../contexts/ApiContext';
import { API_ENDPOINTS, ERROR_MESSAGES, VALIDATION_MESSAGES } from "../../../../constants/constants.js";
import ThemedSelect from '../../../../components/ThemedSelect/ThemedSelect';
import useExclusiveAction from '../../../../hooks/useExclusiveAction';

export function useUserCatalogs(enabled = true) {
  const { apiBaseUrl, accessToken } = useApi();
  const [catalogDepartments, setCatalogDepartments] = useState([]);
  const [catalogDegrees, setCatalogDegrees] = useState([]);
  useEffect(() => {
    if (!apiBaseUrl || !enabled) return;
    const controller = new AbortController();
    const token = accessToken || localStorage.getItem('accessToken');
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    async function load(endpoint, key, update) {
      try {
        const response = await fetch(apiBaseUrl + endpoint, { headers, signal: controller.signal });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        if (!Array.isArray(data[key])) throw new Error('Invalid catalog');
        if (!controller.signal.aborted) update(data[key]);
      } catch {
        if (!controller.signal.aborted) {
          update([]);
          toast.error('Could not load ' + key + '.');
        }
      }
    }
    load(API_ENDPOINTS.MASTER_DATA.DEPARTMENTS, 'departments', setCatalogDepartments);
    load(API_ENDPOINTS.MASTER_DATA.DEGREES, 'degrees', setCatalogDegrees);
    return () => controller.abort();
  }, [apiBaseUrl, accessToken, enabled]);
  return { catalogDepartments, catalogDegrees };
}

export function useUserCreation(ownInstitution, onCreated) {
  const { apiBaseUrl, accessToken } = useApi();
  const [runCreate, creating] = useExclusiveAction();
  const initialValues = {
    name: '',
    email: '',
    role: 'student',
    college_name: ownInstitution ?? '',
    roll_number: '',
    department: '',
    section: '1',
    degree: ''
  };
  const [formData, setFormData] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const handleChange = ({ target: { name, value } }) => {
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => {
      const next = { ...prev };
      delete next[name];
      if (name === 'role' && value !== 'student') {
        delete next.roll_number;
        delete next.department;
      }
      return next;
    });
  };
  const validateForm = () => {
    const newErrors = {};
    if (!formData.name || !formData.name.trim()) {
      newErrors.name = VALIDATION_MESSAGES.USER_NAME_REQUIRED;
    }
    if (!formData.email || !formData.email.trim()) {
      newErrors.email = VALIDATION_MESSAGES.USER_EMAIL_REQUIRED;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = VALIDATION_MESSAGES.USER_EMAIL_INVALID;
    }
    if (!formData.college_name || !formData.college_name.trim()) {
      newErrors.college_name = VALIDATION_MESSAGES.COLLEGE_REQUIRED;
    }
    if (formData.role === 'student') {
      if (!formData.roll_number || !formData.roll_number.trim()) {
        newErrors.roll_number = VALIDATION_MESSAGES.USER_ROLL_NUMBER_REQUIRED;
      }
      if (!formData.department || !formData.department.trim()) {
        newErrors.department = VALIDATION_MESSAGES.USER_DEPARTMENT_REQUIRED;
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  const handleSubmit = event => {
    event.preventDefault();
    if (!validateForm()) {
      const form = event.currentTarget;
      requestAnimationFrame(() => focusFirstInvalidField(form));
      return;
    }
    return runCreate(async () => {
      const { name, email, role, college_name, roll_number, department, section, degree } = formData;
      const payload = { name, email, role, college_name };
      if (role === 'student') Object.assign(payload, { roll_number, department, section, degree });
      try {
        const token = accessToken || localStorage.getItem('accessToken');
        const response = await fetch(apiBaseUrl + API_ENDPOINTS.USERS.CREATE, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token && { Authorization: 'Bearer ' + token })
          },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          const data = await response.json();
          toast.error(data.error || ERROR_MESSAGES.USER_CREATE_FAILED);
          return;
        }
      } catch (error) {
        console.error('Error creating user:', error);
        toast.error(ERROR_MESSAGES.USER_CREATE_FAILED);
        return;
      }
      toast.success('User created successfully.');
      setFormData(initialValues);
      onCreated();
    });
  };
  return { formData, errors, handleChange, handleSubmit, creating };
}

function CreateUser() {
  const ownInstitution = useOwnInstitution();
  const navigate = useNavigate();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const [institutions, setInstitutions] = useState([]);
  const { catalogDepartments, catalogDegrees } = useUserCatalogs();
  const { formData, errors, handleChange, handleSubmit, creating } = useUserCreation(ownInstitution, () => navigate('/admin/users'));
  const collegeOptions = useMemo(() => [{
    value: '',
    label: 'Select College'
  }, ...institutions.map(inst => ({
    value: inst,
    label: inst
  }))], [institutions]);
  useEffect(() => {
    if (!apiBaseUrl) return;
    fetchInstitutions();
  }, [apiBaseUrl, accessToken]);
  const fetchInstitutions = async () => {
    try {
      const token = accessToken || localStorage.getItem('accessToken');
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.INSTITUTIONS.ALL}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token && {
            'Authorization': `Bearer ${token}`
          })
        }
      });
      if (response.ok) {
        const data = await response.json();
        setInstitutions((data.institutions || []).map(inst => typeof inst === 'string' ? inst : inst.name));
      }
    } catch (error) {
      console.error('Error fetching institutions:', error);
    }
  };
  return <PageContent className="create-page" view="CreateUser" backAction={<ActionButton variant="secondary" className="btn-back" disabled={creating} onClick={() => navigate('/admin/users')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          Back
        </ActionButton>}>


      <div className="create-page-content">
        <form aria-busy={creating} onSubmit={handleSubmit} className="create-form">
          <ValidationSummary errors={errors} />
          <Panel className="form-section">
            <h2>Account details</h2>

            <FieldGroup className="form-group">
              <label>Role <span className="required">*</span></label>
              {ownInstitution !== null ? <input readOnly aria-label="Role" value="Student" /> : <ThemedSelect name="role" value={formData.role} disabled={creating} onChange={handleChange} className="user-styled-select" options={[{
              value: 'student',
              label: 'Student'
            }, {
              value: 'college_admin',
              label: 'College Admin'
            }]} />}
            </FieldGroup>

            <FieldGroup className="form-group">
              <label>College/Institution <span className="required">*</span></label>
              {ownInstitution !== null ? <input aria-label="Institution" readOnly value={ownInstitution} /> : <ThemedSelect name="college_name" value={formData.college_name} disabled={creating} onChange={handleChange} className={`user-styled-select${errors.college_name ? ' error' : ''}`} options={collegeOptions} />}
              {errors.college_name && <span className="error-text">{errors.college_name}</span>}
            </FieldGroup>

            <FieldGroup className="form-group">
              <label>Name <span className="required">*</span></label>
              <input type="text" name="name" value={formData.name} disabled={creating} onChange={handleChange} className={errors.name ? 'error' : ''} placeholder="Enter full name" />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </FieldGroup>

            <FieldGroup className="form-group">
              <label>Email <span className="required">*</span></label>
              <input type="email" name="email" value={formData.email} disabled={creating} onChange={handleChange} className={errors.email ? 'error' : ''} placeholder="user@example.com" />
              {errors.email && <span className="error-text">{errors.email}</span>}
            </FieldGroup>

          </Panel>

          {formData.role === 'student' && <Panel className="form-section">
              <h2>Student details</h2>

              <FieldGroup className="form-group">
                <label>Roll Number <span className="required">*</span></label>
                <input type="text" name="roll_number" value={formData.roll_number} disabled={creating} onChange={handleChange} className={errors.roll_number ? 'error' : ''} placeholder="Enter roll number" />
                {errors.roll_number && <span className="error-text">{errors.roll_number}</span>}
              </FieldGroup>

              <FieldGroup className="form-group">
                <label>Department <span className="required">*</span></label>
                <ThemedSelect name="department" value={formData.department} disabled={creating} onChange={handleChange} className={`user-styled-select${errors.department ? ' error' : ''}`} options={[{
              value: '',
              label: 'Select Department'
            }, ...catalogDepartments.map(d => ({
              value: d.name,
              label: d.name
            }))]} />
                {errors.department && <span className="error-text">{errors.department}</span>}
              </FieldGroup>

              <FieldGroup className="form-group">
                <label>Section</label>
                <input type="text" name="section" value={formData.section} disabled={creating} onChange={handleChange} placeholder="Enter section" />
              </FieldGroup>

              <FieldGroup className="form-group">
                <label>Degree</label>
                <ThemedSelect name="degree" value={formData.degree} disabled={creating} onChange={handleChange} className="user-styled-select" options={[{
              value: '',
              label: 'Select Degree (optional)'
            }, ...catalogDegrees.map(d => ({
              value: d.name,
              label: d.name
            }))]} />
              </FieldGroup>
            </Panel>}

          <div className="form-actions">
            <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={() => navigate('/admin/users')} disabled={creating}>
              Cancel
            </ActionButton>
            <ActionButton variant="primary" type="submit" className="btn-primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create User'}
            </ActionButton>
          </div>
        </form>
      </div>
    </PageContent>;
}
export default CreateUser;
