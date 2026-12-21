import { DialogLayer, DialogSurface } from '../../Dialog';
import { createViewStyles } from "../../viewStyles";
const styles = createViewStyles("PasswordSetup");
import { FieldGroup, ActionButton } from "../../Primitives";
import { useState } from 'react';
import { useApi } from "../../../contexts/ApiContext";
import { API_ENDPOINTS, ERROR_MESSAGES } from "../../../constants/constants";
function PasswordSetup({
  userId,
  otp,
  onComplete,
  onCancel
}) {
  const {
    apiBaseUrl
  } = useApi();
  const [formData, setFormData] = useState({
    newPassword: '',
    confirmPassword: ''
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const handleChange = e => {
    const {
      name,
      value
    } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setErrors(prev => ({
      ...prev,
      [name]: '',
      submit: '',
      confirmPassword: name === 'newPassword' && !formData.confirmPassword ? prev.confirmPassword : ''
    }));
  };
  const validateForm = () => {
    const newErrors = {};
    if (!formData.newPassword) {
      newErrors.newPassword = 'Password is required';
    } else if (formData.newPassword.length < 6) {
      newErrors.newPassword = 'Password must be at least 6 characters';
    }
    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password';
    } else if (formData.newPassword !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  const handleSubmit = async e => {
    e.preventDefault();
    if (loading || !validateForm()) return;
    setLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.SET_PASSWORD}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          userId,
          otp,
          newPassword: formData.newPassword
        })
      });
      if (response.ok) {
        onComplete();
      } else {
        const data = await response.json();
        setErrors({ submit: data?.error || ERROR_MESSAGES.PASSWORD_SET_FAILED });
      }
    } catch {
      setErrors({ submit: ERROR_MESSAGES.PASSWORD_SET_FAILED });
    } finally {
      setLoading(false);
    }
  };
  return <DialogLayer className={styles.overlay} dismissible={false} busy={loading}>
      <DialogSurface className={styles.modal}>
        <h2>Set Your Password</h2>
        <p>OTP verified! Please create a new password for your account.</p>

        <form onSubmit={handleSubmit}>
          <FieldGroup className={styles.formGroup}>
            <label htmlFor="newPassword">New Password *</label>
            <input disabled={loading} id="newPassword" autoComplete="new-password" type="password" name="newPassword" value={formData.newPassword} onChange={handleChange} placeholder="Minimum 6 characters" className={errors.newPassword ? styles.error : ''} />
            {errors.newPassword && <span className={styles.errorText}>{errors.newPassword}</span>}
          </FieldGroup>

          <FieldGroup className={styles.formGroup}>
            <label htmlFor="confirmPassword">Confirm Password *</label>
            <input disabled={loading} id="confirmPassword" autoComplete="new-password" type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} placeholder="Re-enter your password" className={errors.confirmPassword ? styles.error : ''} />
            {errors.confirmPassword && <span className={styles.errorText}>{errors.confirmPassword}</span>}
          </FieldGroup>

          {errors.submit && <p role="alert" className={styles.errorText}>{errors.submit}</p>}
          <div className={styles.formActions}>
            <ActionButton variant="secondary" type="button" disabled={loading} onClick={onCancel}>
              Back to sign in
            </ActionButton>
            <ActionButton variant="primary" type="submit" className={styles.btnPrimary} disabled={loading}>
              {loading ? 'Setting Password...' : 'Set Password'}
            </ActionButton>
          </div>
        </form>
      </DialogSurface>
    </DialogLayer>;
}
export default PasswordSetup;
