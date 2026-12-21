import { PageContent, ActionButton, FieldGroup } from "../../design/Primitives";
import { createViewStyles } from "../../design/viewStyles";
import { useState, useEffect, useRef } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { useApi } from '../../contexts/ApiContext';

const styles = createViewStyles("PersonalDetails");
const profileFields = [
  'mobile_number', 'alternate_mobile', 'gender', 'date_of_birth',
  'address_line1', 'address_line2', 'city', 'state', 'country', 'postal_code',
  'linkedin_url', 'github_url', 'portfolio_url', 'bio', 'profile_picture_url',
  'emergency_contact_name', 'emergency_contact_phone'
];

function readProfile(details) {
  if (details !== null && (!details || typeof details !== 'object' || Array.isArray(details))) {
    throw new Error('Invalid profile response');
  }
  // The API replaces every column, including the picture that this form cannot edit.
  const fields = Object.fromEntries(profileFields.map(name => [name, details?.[name] ?? null]));
  if (fields.date_of_birth) fields.date_of_birth = fields.date_of_birth.split('T')[0];
  return fields;
}

function PersonalDetails() {
  const { user } = useOutletContext();
  return <ProfileForm key={user?.id} user={user} />;
}

function ProfileForm({ user }) {
  const { apiBaseUrl, accessToken } = useApi();
  const navigate = useNavigate();
  const [formData, setFormData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const errorRef = useRef(null);
  const endpoint = `${apiBaseUrl}/api/user-details/me`;
  const token = accessToken || localStorage.getItem('accessToken');

  useEffect(() => {
    if (formData || loadFailed) return;
    const controller = new AbortController();
    async function loadProfile() {
      try {
        const response = await fetch(endpoint, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Profile request failed');
        const { details } = await response.json();
        if (!controller.signal.aborted) setFormData(readProfile(details));
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      }
    }
    loadProfile();
    return () => controller.abort();
  }, [endpoint, token, formData, loadFailed]);

  useEffect(() => {
    if (message?.field) document.getElementById(message.field)?.focus();
    else if (loadFailed || message?.type === 'error') errorRef.current?.focus();
  }, [loadFailed, message]);

  const handleChange = e => {
    if (saving) return;
    const { name, value } = e.target;
    setMessage(null);
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!formData || saving) return;
    const missing = ['mobile_number', 'gender', 'city', 'state', 'country'].find(field => !String(formData[field] || '').trim());
    if (missing) {
      const field = e.currentTarget.elements.namedItem(missing);
      setMessage({ type: 'error', field: missing, text: 'Please complete ' + (field?.labels?.[0]?.textContent.replace('*', '').trim() || 'this field') + '.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });
      if (response.ok) {
        setMessage({ type: 'success', text: 'Personal details saved successfully!' });
        window.dispatchEvent(new CustomEvent('profileUpdated'));
      } else {
        const data = await response.json();
        setMessage({
          type: 'error',
          text: typeof data?.error === 'string' && data.error || 'Could not save your details. Please try again.'
        });
      }
    } catch {
      setMessage({ type: 'error', text: 'Could not save your details. Please try again.' });
    } finally {
      setSaving(false);
    }
  };
  if (!formData && !loadFailed) {
    return <PageContent className={styles.personalDetailsLoading} view="PersonalDetails" aria-busy="true">
        <div className={styles.spinner}></div>
        <p role="status">Loading personal details…</p>
      </PageContent>;
  }
  return <PageContent className={styles.personalDetails} view="PersonalDetails" backAction={<ActionButton variant="secondary" className={styles.backBtn} disabled={saving} onClick={() => navigate(-1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Back
        </ActionButton>}>
      {loadFailed ? <>
        <p role="alert" tabIndex={-1} ref={errorRef}>Could not load your personal details. Try again before editing.</p>
        <ActionButton variant="primary" onClick={() => setLoadFailed(false)}>Retry</ActionButton>
      </> : <form onSubmit={handleSubmit} className={styles.personalDetailsForm} aria-busy={saving}>
        <fieldset disabled={saving} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <header className="profile-identity">
          <span className="profile-initial" aria-hidden="true">{(user?.name || user?.email || '?').trim().charAt(0).toUpperCase()}</span>
          <div className="profile-account">
            <strong>{user?.name || user?.email}</strong>
            {user?.college_name && <span>{user.college_name}</span>}
          </div>
            {user?.role === 'student' && <dl className="profile-department">
              <dt>Department</dt>
              <dd>{user.department || 'Not assigned'}</dd>
            </dl>}
        </header>
        <section className={styles.formSection}>
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            Personal details
          </h2>
          <div className={styles.formGrid}>

            <FieldGroup className={styles.formGroup}>
              <label htmlFor="mobile_number">Mobile number *</label>
              <input type="tel" id="mobile_number" name="mobile_number" required value={formData.mobile_number || ''} onChange={handleChange} placeholder="+1 234 567 8900" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="alternate_mobile">Alternate mobile</label>
              <input type="tel" id="alternate_mobile" name="alternate_mobile" value={formData.alternate_mobile || ''} onChange={handleChange} placeholder="+1 234 567 8900" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="gender">Gender *</label>
              <select id="gender" name="gender" required value={formData.gender || ''} onChange={handleChange}>
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="date_of_birth">Date of birth</label>
              <input type="date" id="date_of_birth" name="date_of_birth" value={formData.date_of_birth || ''} onChange={handleChange} />
            </FieldGroup>
          </div>
        </section>

        <section className={styles.formSection}>
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            Address
          </h2>
          <div className={styles.formGrid}>
            <FieldGroup className={`${styles.formGroup} ${styles.fullWidth}`}>
              <label htmlFor="address_line1">Address line 1</label>
              <input type="text" id="address_line1" name="address_line1" value={formData.address_line1 || ''} onChange={handleChange} placeholder="Street address, P.O. box" />
            </FieldGroup>
            <FieldGroup className={`${styles.formGroup} ${styles.fullWidth}`}>
              <label htmlFor="address_line2">Address line 2</label>
              <input type="text" id="address_line2" name="address_line2" value={formData.address_line2 || ''} onChange={handleChange} placeholder="Apartment, suite, unit, building, floor" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="city">City *</label>
              <input type="text" id="city" name="city" required value={formData.city || ''} onChange={handleChange} placeholder="City" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="state">State *</label>
              <input type="text" id="state" name="state" required value={formData.state || ''} onChange={handleChange} placeholder="State / Province" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="country">Country *</label>
              <input type="text" id="country" name="country" required value={formData.country || ''} onChange={handleChange} placeholder="Country" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="postal_code">Postal code</label>
              <input type="text" id="postal_code" name="postal_code" value={formData.postal_code || ''} onChange={handleChange} placeholder="Postal / ZIP code" />
            </FieldGroup>
          </div>
        </section>

        <section className={styles.formSection}>
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            Professional links
          </h2>
          <div className={styles.formGrid}>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="linkedin_url">LinkedIn URL</label>
              <input type="url" id="linkedin_url" name="linkedin_url" value={formData.linkedin_url || ''} onChange={handleChange} placeholder="https://linkedin.com/in/username" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="github_url">GitHub URL</label>
              <input type="url" id="github_url" name="github_url" value={formData.github_url || ''} onChange={handleChange} placeholder="https://github.com/username" />
            </FieldGroup>
            <FieldGroup className={`${styles.formGroup} ${styles.fullWidth}`}>
              <label htmlFor="portfolio_url">Portfolio URL</label>
              <input type="url" id="portfolio_url" name="portfolio_url" value={formData.portfolio_url || ''} onChange={handleChange} placeholder="https://yourportfolio.com" />
            </FieldGroup>
          </div>
        </section>

        <section className={styles.formSection}>
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            About you
          </h2>
          <FieldGroup className={`${styles.formGroup} ${styles.fullWidth}`}>
            <label htmlFor="bio">Bio</label>
            <textarea id="bio" name="bio" value={formData.bio || ''} onChange={handleChange} placeholder="Tell us a little about yourself..." rows="3" />
          </FieldGroup>
        </section>

        <section className={styles.formSection}>
          <h2>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
            </svg>
            Emergency contact
          </h2>
          <div className={styles.formGrid}>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="emergency_contact_name">Contact name</label>
              <input type="text" id="emergency_contact_name" name="emergency_contact_name" value={formData.emergency_contact_name || ''} onChange={handleChange} placeholder="Full name" />
            </FieldGroup>
            <FieldGroup className={styles.formGroup}>
              <label htmlFor="emergency_contact_phone">Contact phone</label>
              <input type="tel" id="emergency_contact_phone" name="emergency_contact_phone" value={formData.emergency_contact_phone || ''} onChange={handleChange} placeholder="+1 234 567 8900" />
            </FieldGroup>
          </div>
        </section>

        </fieldset>
      {message && <div role={message.type === 'error' ? 'alert' : 'status'} ref={errorRef} tabIndex={-1} className={`${styles.messageBanner} ${styles[message.type]}`}>
          {message.type === 'success' ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>}
          <span>{message.text}</span>
        </div>}
        <div className={styles.formActions}>
          <ActionButton variant="secondary" type="button" className={styles.btnSecondary} disabled={saving} onClick={() => navigate(-1)}>
            Cancel
          </ActionButton>
          <ActionButton variant="primary" type="submit" className={styles.btnPrimary} disabled={saving}>
            {saving ? <>
                <span className={styles.btnSpinner}></span>
                Saving...
              </> : <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                Save Changes
              </>}
          </ActionButton>
        </div>
      </form>}
    </PageContent>;
}
export default PersonalDetails;
