import { Link } from 'react-router-dom';
import { IconArrowRight } from '@tabler/icons-react';
import logo from '../assets/learnhub-logo.png';
import './Auth.css';

export default function ResetPassword() {
  return (
    <main className="auth-page">
      <div className="auth-container">
        <div className="auth-header">
          <div className="auth-logo">
            <img src={logo} alt="Learn Hub logo" className="auth-logo-image" />
          </div>
          <h1>Password recovery unavailable</h1>
          <p>Password recovery is unavailable for local accounts. Create a new account with another email address.</p>
        </div>
        <div className="auth-reset-complete">
          <Link to="/login" className="auth-button primary">
            Back to sign in <IconArrowRight size={18} />
          </Link>
        </div>
      </div>
    </main>
  );
}
