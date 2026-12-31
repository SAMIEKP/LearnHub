import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IconMail, IconLock, IconEye, IconEyeOff, IconArrowRight, IconBrandGoogle, IconBrandFacebook } from '@tabler/icons-react';
import { useAppStore } from '../store/useAppStore';
import { refreshLocalSession, requestPasswordReset, signInAdminAccount, signInLocalAccount } from '../auth/localAuth';
import { API_BASE_URL } from '../api/client';
import logo from '../assets/learnhub-logo.png';
import './Auth.css';

const SOCIAL_AUTH_ERRORS = {
  provider_unavailable: 'Social sign-in is not configured yet. Contact the Learn Hub administrator.',
  invalid_state: 'Social sign-in could not be verified. Please try again.',
  cancelled: 'Social sign-in was cancelled.',
  admin_account: 'Admin accounts must use the Admin sign-in form.',
  failed: 'We could not sign in with that social account. Check the account and try again.',
};

export default function Login({ adminPortal = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const showAction = useAppStore((state) => state.showAction);
  const login = useAppStore((state) => state.login);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState(() => SOCIAL_AUTH_ERRORS[searchParams.get('socialError')] || '');
  const [resetUrl, setResetUrl] = useState('');
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  useEffect(() => {
    if (searchParams.get('socialSuccess') !== '1') return;
    let active = true;
    refreshLocalSession()
      .then((user) => {
        if (!active) return;
        login(user);
        showAction('Signed in successfully.');
        navigate('/');
      })
      .catch(() => {
        if (active) setFeedback('Social sign-in finished, but Learn Hub could not verify the session. Please try again.');
      });
    return () => { active = false; };
  }, [login, navigate, searchParams, showAction]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback('');
    setResetUrl('');
    setIsLoading(true);

    try {
      const signIn = adminPortal ? signInAdminAccount : signInLocalAccount;
      const user = await signIn({
        email: formData.email,
        password: formData.password,
      });
      login(user);
      showAction('Login successful! Welcome back.');
      navigate(adminPortal ? '/admin' : '/');
    } catch (error) {
      setFeedback(error.message || 'Unable to sign in right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setFeedback('');
    setResetUrl('');
    const email = formData.email.trim().toLowerCase();
    if (!email) {
      setFeedback('Enter your email address first, then choose Forgot password.');
      return;
    }
    setIsLoading(true);
    try {
      const result = await requestPasswordReset(email);
      setFeedback(result.message || 'If an account exists for that email, a password reset link has been sent.');
      setResetUrl(result.resetUrl || '');
    } catch (error) {
      setFeedback(error.message || 'Unable to send a password reset link. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialSignIn = (provider) => {
    setFeedback('');
    window.location.assign(`${API_BASE_URL}/auth/oauth/${provider}`);
  };

  const handleChange = (e) => {
    setResetUrl('');
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  return (
    <div className="auth-page auth-login-page">
      <div className="auth-container">
        <div className="auth-header">
          <div className="auth-logo">
            <img src={logo} alt="Learn Hub logo" className="auth-logo-image" />
          </div>
          <h1>{adminPortal ? 'Admin sign in' : 'Welcome'}</h1>
          <p>{adminPortal ? 'Sign in to the Learn Hub administration dashboard' : 'Sign in to continue to Learn Hub'}</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email address</label>
            <div className="input-wrapper">
              <IconMail size={18} className="input-icon" />
              <input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                value={formData.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-wrapper">
              <IconLock size={18} className="input-icon" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={formData.password}
                onChange={handleChange}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
          </div>

          <div className="form-actions">
            <label className="checkbox-label">
              <input type="checkbox" name="remember" />
              <span>Remember me</span>
            </label>
            <button type="button" className="link auth-text-button" onClick={handlePasswordReset} disabled={isLoading}>Forgot password?</button>
          </div>

          {feedback && <p className="auth-feedback" role="alert">{feedback}</p>}
          {resetUrl && (
            <p className="auth-feedback">
              <a className="link" href={resetUrl}>Open development reset link</a>
            </p>
          )}
          <button type="submit" className="auth-button primary" disabled={isLoading}>
            {isLoading ? 'Signing in...' : 'Sign in'}
            {!isLoading && <IconArrowRight size={18} />}
          </button>
        </form>

        {!adminPortal && (
          <>
            <div className="auth-divider">
              <span>or continue with</span>
            </div>

            <div className="social-buttons">
              <button type="button" className="social-button google" onClick={() => handleSocialSignIn('google')} disabled={isLoading}>
                <IconBrandGoogle size={18} />
                <span>Google</span>
              </button>
              <button type="button" className="social-button facebook" onClick={() => handleSocialSignIn('facebook')} disabled={isLoading}>
                <IconBrandFacebook size={18} />
                <span>Facebook</span>
              </button>
            </div>
          </>
        )}

        <div className="auth-footer">
          {adminPortal ? (
            <p>Need an admin account? <Link to="/admin/register" className="link">Sign up</Link></p>
          ) : (
            <p>Don't have an account? <Link to="/register" className="link">Sign up</Link></p>
          )}
        </div>
      </div>
    </div>
  );
}
