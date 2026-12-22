import { useState } from 'react';
import { loginUser, registerUser } from './api.js';

export default function AuthPage({ mode, onAuthenticated, onRegistrationComplete, onModeChange }) {
  const isRegistration = mode === 'register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMessage('');
    setStatusMessage('');

    if (isRegistration && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      if (isRegistration) {
        await registerUser(normalizedEmail, password);
        setStatusMessage('Account created. Signing you in…');

        try {
          const result = await loginUser(normalizedEmail, password);
          onAuthenticated(result.user);
        } catch {
          onRegistrationComplete();
        }
      } else {
        const result = await loginUser(normalizedEmail, password);
        onAuthenticated(result.user);
      }
    } catch (error) {
      setErrorMessage(error.status
        ? error.message
        : 'Unable to reach the server. Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="page-content auth-page" aria-labelledby="auth-heading">
      <div className="auth-card panel">
        <p className="eyebrow">{isRegistration ? 'A space of your own' : 'Welcome back'}</p>
        <h1 id="auth-heading" tabIndex="-1">{isRegistration ? 'Create your account' : 'Sign in to AccessBridge'}</h1>
        <p className="page-intro">
          {isRegistration
            ? 'Save a place for your learning and the way you like to use AccessBridge.'
            : 'Sign in to continue to your AccessBridge dashboard.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={320}
              required
              readOnly={isSubmitting}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={isRegistration ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={72}
              required
              readOnly={isSubmitting}
            />
          </div>

          {isRegistration && (
            <div className="auth-field">
              <label htmlFor="auth-confirm-password">Confirm password</label>
              <input
                id="auth-confirm-password"
                name="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                maxLength={72}
                required
                readOnly={isSubmitting}
                aria-invalid={Boolean(errorMessage && password !== confirmPassword)}
                aria-describedby={errorMessage && password !== confirmPassword ? 'auth-error' : undefined}
              />
            </div>
          )}

          {errorMessage && <p className="auth-error" id="auth-error" role="alert">{errorMessage}</p>}
          {statusMessage && <p className="auth-status" role="status" aria-live="polite">{statusMessage}</p>}

          <button className="button button-primary auth-submit" type="submit" aria-disabled={isSubmitting}>
            {isSubmitting
              ? (isRegistration ? 'Creating account…' : 'Signing in…')
              : (isRegistration ? 'Create account' : 'Sign in')}
          </button>
        </form>

        <p className="auth-switch">
          {isRegistration ? 'Already have an account?' : 'New to AccessBridge?'}
          <button
            className="text-button"
            type="button"
            onClick={() => {
              if (!isSubmitting) onModeChange(isRegistration ? 'login' : 'register');
            }}
            aria-disabled={isSubmitting}
          >
            {isRegistration ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </section>
  );
}
