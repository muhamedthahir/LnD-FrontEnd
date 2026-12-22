import { DialogLayer } from "../../design/Dialog";
import { FieldGroup, ActionButton, PageContent } from "../../design/Primitives";
import { createViewStyles } from "../../design/viewStyles";
const styles = createViewStyles("Login");
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import PasswordSetup from '../../components/PasswordSetup/PasswordSetup';
import InputModal from '../../components/InputModal/InputModal';
import { useApi, AUTH_REMEMBER_ME_KEY } from '../../contexts/ApiContext';
import { hasPersistedSession, AUTH_SYNC_CHANNEL, broadcastAuthSync } from "../../auth/sessionClient.js";
import { useMasterData } from "../../hooks/useMasterData.js";
import { API_ENDPOINTS, SUCCESS_MESSAGES, ERROR_MESSAGES } from "../../constants/constants.js";
function Login({ onClose }) {
  const {
    apiBaseUrl,
    setTokens,
    accessToken,
    refreshToken
  } = useApi();
  const {
    loadAllData
  } = useMasterData();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    rememberMe: localStorage.getItem(AUTH_REMEMBER_ME_KEY) === '1'
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [requiresPasswordSetup, setRequiresPasswordSetup] = useState(false);
  const [passwordSetupData, setPasswordSetupData] = useState(null);
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const redirectIfSession = useCallback(() => {
    if (requiresPasswordSetup) return;
    if (hasPersistedSession() || accessToken || refreshToken) {
      navigate('/dashboard', {
        replace: true
      });
    }
  }, [navigate, requiresPasswordSetup, accessToken, refreshToken]);
  useEffect(() => {
    redirectIfSession();
    const onStorage = e => {
      if (e.storageArea !== localStorage) return;
      if (e.key === 'accessToken' || e.key === 'refreshToken' || e.key === null) {
        redirectIfSession();
      }
    };
    window.addEventListener('storage', onStorage);
    let bc;
    try {
      bc = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      bc.onmessage = () => redirectIfSession();
    } catch {}
    return () => {
      window.removeEventListener('storage', onStorage);
      try {
        bc?.close();
      } catch {}
    };
  }, [redirectIfSession]);
  const validateEmail = email => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };
  const handleChange = e => {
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
  const handleSubmit = async e => {
    e.preventDefault();
    const newErrors = {};
    if (!formData.email) {
      newErrors.email = 'Email is required';
    } else if (!validateEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }
    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setIsLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.LOGIN}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          rememberMe: formData.rememberMe
        })
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({
          error: 'Login failed'
        }));
        throw new Error(errorData.error || `Login failed: ${response.status}`);
      }
      const data = await response.json();
      if (data.requiresPasswordSetup) {
        setPasswordSetupData({
          userId: data.userId,
          otp: formData.password
        });
        setRequiresPasswordSetup(true);
        return;
      }
      if (!data.user) {
        throw new Error('Login response missing user data');
      }
      if (!data.accessToken) {
        throw new Error('Login response missing access token');
      }
      if (!data.refreshToken) {
        throw new Error('Login response missing refresh token');
      }
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem(AUTH_REMEMBER_ME_KEY, formData.rememberMe ? '1' : '0');
      setTokens(data.accessToken, data.refreshToken);
      broadcastAuthSync();
      loadAllData().catch(console.error);
      toast.success('Login successful!');
      navigate('/dashboard', {
        replace: true
      });
    } catch (error) {
      console.error('Login failed:', error);
      setErrors({
        submit: error.message || 'Login failed. Please check your credentials.'
      });
    } finally {
      setIsLoading(false);
    }
  };
  const handleForgotPassword = async email => {
    if (!validateEmail(email)) {
      toast.error('Please enter a valid email address');
      return;
    }
    try {
      const response = await fetch(`${apiBaseUrl}${API_ENDPOINTS.AUTH.FORGOT_PASSWORD}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email
        })
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data?.error || 'Failed to send reset email');
      }
      toast.success('If the email exists, a reset link has been sent.');
    } catch (error) {
      console.error('Forgot password error:', error);
      toast.error(error.message || 'Failed to send reset email');
    }
  };
  const handlePasswordSetupComplete = () => {
    setRequiresPasswordSetup(false);
    setPasswordSetupData(null);
    setFormData({
      email: '',
      password: '',
      rememberMe: localStorage.getItem(AUTH_REMEMBER_ME_KEY) === '1'
    });
    toast.success(SUCCESS_MESSAGES.PASSWORD_SET);
  };
  if (requiresPasswordSetup && passwordSetupData) {
    return <PasswordSetup userId={passwordSetupData.userId} otp={passwordSetupData.otp} onComplete={handlePasswordSetupComplete} />;
  }
  const locked = isLoading || showForgotPasswordModal;
  return <DialogLayer onClose={onClose} busy={locked} className="zen-login-layer">
    <div className="cz-auth zen-login" role="dialog" aria-modal="true" aria-labelledby="login-title" tabIndex={-1}>
      <section className="cz-auth-content">
        <div className="cz-auth-form">

          <h2 className="cz-auth-title" id="login-title">Sign in to CampusZen</h2>
          <form onSubmit={handleSubmit} className={styles.loginForm}>
              <FieldGroup className={`${styles.formGroup} ${styles.loginCred} ${errors.email ? styles.hasError : ''}`}>
                <label htmlFor="email">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                  Email Address
                </label>
                <input type="email" id="email" name="email" value={formData.email} onChange={handleChange} placeholder="student@university.edu" autoComplete="email" />
                {errors.email && <span className={styles.errorMessage}>{errors.email}</span>}
              </FieldGroup>

              <FieldGroup className={`${styles.formGroup} ${styles.loginCred} ${errors.password ? styles.hasError : ''}`}>
                <label htmlFor="password">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  Password
                </label>
                <div className={styles.passwordInputWrapper}>
                  <input type={showPassword ? 'text' : 'password'} id="password" name="password" value={formData.password} onChange={handleChange} placeholder="Enter password or OTP from email" autoComplete="current-password" />
                  <ActionButton type="button" className={styles.passwordToggle} onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>}
                  </ActionButton>
                </div>
                {errors.password && <span className={styles.errorMessage}>{errors.password}</span>}
              </FieldGroup>

              {errors.submit && <div className={styles.errorMessage} style={{
            marginTop: '10px',
            textAlign: 'center'
          }}>
                  {errors.submit}
                </div>}

              <div className={styles.formOptions}>
                <label className={styles.rememberMe}>
                  <input type="checkbox" name="rememberMe" checked={formData.rememberMe} onChange={e => setFormData(prev => ({
                ...prev,
                rememberMe: e.target.checked
              }))} />
                  <span className={styles.checkmark}></span>
                  Remember me
                </label>
                <ActionButton type="button" className={styles.forgotPassword} onClick={() => setShowForgotPasswordModal(true)}>
                  Forgot password?
                </ActionButton>
              </div>

              <ActionButton type="submit" className={styles.submitBtn} disabled={isLoading}>
                    Sign In
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
              </ActionButton>
            </form><p className="cz-auth-help">Need an account? Contact your institution administrator.</p></div><button type="button" className="zen-dismiss" disabled={locked} aria-label="Close sign in" onClick={onClose}>×</button></section></div><InputModal isOpen={showForgotPasswordModal} onClose={() => setShowForgotPasswordModal(false)} onConfirm={handleForgotPassword} title="Reset your password" label="Email address" placeholder="you@university.edu" initialValue={formData.email} confirmText="Send reset link" type="email" /></DialogLayer>;
}
export default Login;
