import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IconLock, IconArrowRight } from '@tabler/icons-react';
import { resetLocalPassword } from '../auth/localAuth';
import logo from '../assets/learnhub-logo.png';
import './Auth.css';

export default function PasswordReset() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFeedback('');
    if (!token) {
      setFeedback('This password reset link is invalid or has expired.');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setFeedback('Password must be between 8 and 128 characters.');
      return;
    }
    if (password !== confirmation) {
      setFeedback('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await resetLocalPassword({ token, password });
      setFeedback(result.message || 'Password updated. Sign in with your new password.');
      setIsSuccess(true);
    } catch (error) {
      setFeedback(error.message || 'Unable to reset your password. Request a new reset link.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page auth-login-page">
      <div className="auth-container">
        <div className="auth-header">
          <div className="auth-logo"><img src={logo} alt="Learn Hub logo" className="auth-logo-image" /></div>
          <h1>Reset your password</h1>
          <p>Choose a new password for your Learn Hub account.</p>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="new-password">New password</label>
            <div className="input-wrapper"><IconLock size={18} className="input-icon" /><input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
          </div>
          <div className="form-group">
            <label htmlFor="confirm-new-password">Confirm new password</label>
            <div className="input-wrapper"><IconLock size={18} className="input-icon" /><input id="confirm-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></div>
          </div>
          {feedback && <p className="auth-feedback" role="alert">{feedback}</p>}
          <button type="submit" className="auth-button primary" disabled={isLoading || isSuccess}>{isLoading ? 'Updating password…' : 'Update password'}{!isLoading && <IconArrowRight size={18} />}</button>
          {isSuccess && <Link to="/login" className="auth-button secondary">Continue to sign in</Link>}
        </form>
        <div className="auth-footer"><p><Link to="/login" className="link">Return to sign in</Link></p></div>
      </div>
    </div>
  );
}
