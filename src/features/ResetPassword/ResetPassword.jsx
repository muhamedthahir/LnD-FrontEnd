import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import ThemeSwitch from '../../design/ThemeSwitch';
import { ActionButton, PageContent } from '../../design/Primitives';
import { createViewStyles } from '../../design/viewStyles';
import { useApi } from '../../contexts/ApiContext';
import { API_ENDPOINTS } from '../../constants/constants.js';

const styles = createViewStyles('ResetPassword');

export default function ResetPassword() {
  const { search } = useLocation();
  return <PageContent className={styles.container} view="ResetPassword">
    <div className="cz-auth-theme"><ThemeSwitch /></div>
    <div className={styles.card}>
      <Link to="/login" className="cz-brand cz-auth-brand"><img className="cz-brand-mark" src="/campuszen-logo.png" alt="" /><span className="cz-brand-name">CampusZen</span></Link>
      <h1>Reset password</h1>
      <ResetForm key={search} />
    </div>
  </PageContent>;
}

function ResetForm() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { apiBaseUrl } = useApi();
  const token = searchParams.get('token')?.trim();
  const [formData, setFormData] = useState({
    email: searchParams.get('email') || '',
    newPassword: '',
    confirmPassword: ''
  });
  const [errors, setErrors] = useState({});
  const [expired, setExpired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pending = useRef(null);

  useLayoutEffect(() => () => pending.current?.abort(), []);

  if (!token || expired) {
    return <>
      <p role="alert" className={styles.subtitle}>
        {expired ? 'This reset link is invalid or has expired.' : 'This reset link is incomplete.'}
        {' '}Use Forgot Password on the sign-in page to request a new link.
      </p>
      <Link to="/login" replace>Return to sign in</Link>
    </>;
  }

  const handleChange = e => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({
      ...prev, [name]: undefined, request: undefined,
      ...(name === 'newPassword' && { confirmPassword: undefined })
    }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (pending.current) return;
    const { email, newPassword, confirmPassword } = formData;
    const validation = {};
    if (!email.trim()) validation.email = 'Email is required';
    else if (e.currentTarget.elements.email.validity.typeMismatch) validation.email = 'Enter a valid email address';
    if (newPassword.length < 6) validation.newPassword = 'Password must be at least 6 characters';
    if (newPassword !== confirmPassword) validation.confirmPassword = 'Passwords do not match';
    setErrors(validation);
    if (Object.keys(validation).length) return;

    const controller = new AbortController();
    pending.current = controller;
    setIsSubmitting(true);
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.RESET_PASSWORD}`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), token, newPassword, confirmPassword })
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        const message = data?.error || data?.message;
        if (response.status === 410 || /expired|invalid.*(token|link)|(token|link).*invalid/i.test(message)) {
          setExpired(true);
        } else {
          setErrors({ request: typeof message === 'string' && message || 'Failed to reset password. Please try again.' });
        }
        return;
      }
      toast.success(data?.message || 'Password reset successfully');
      navigate('/login', { replace: true });
    } catch {
      if (!controller.signal.aborted) setErrors({ request: 'Failed to reset password. Please try again.' });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setIsSubmitting(false);
    }
  };

  const field = (name, label, placeholder) => (
    <label>
      {label}
      <input type={name === 'email' ? 'email' : 'password'} name={name}
        value={formData[name]} onChange={handleChange} placeholder={placeholder}
        autoComplete={name === 'email' ? 'email' : 'new-password'} required disabled={isSubmitting}
        aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `reset-${name}-error` : undefined} />
      {errors[name] && <span id={`reset-${name}-error`} role="alert">{errors[name]}</span>}
    </label>
  );

  return <>
    <p className={styles.subtitle}>Enter your new password to continue.</p>
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      {field('email', 'Email Address', 'Enter your email')}
      {field('newPassword', 'New Password', 'Enter new password')}
      {field('confirmPassword', 'Confirm New Password', 'Re-enter new password')}
      {errors.request && <p role="alert">{errors.request}</p>}
      <ActionButton variant="secondary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Updating...' : 'Reset Password'}
      </ActionButton>
    </form>
  </>;
}
