import { useEffect, useRef, useState } from 'react';
import {
  getAccessibilityProfile,
  getCurrentUser,
  getHealth,
  logoutUser,
  updateAccessibilityProfile,
} from './api.js';
import AuthPage from './AuthPage.jsx';
import LearningWorkspace from './LearningWorkspace.jsx';
import SettingsPanel from './SettingsPanel.jsx';

const DEFAULT_PREFERENCES = {
  fontSize: 'normal',
  highContrast: false,
  largeTargets: false,
  simplifiedNavigation: false,
  readAloud: true,
};

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', description: 'Your overview' },
  { id: 'learning', label: 'Learning', description: 'Read and practise' },
  { id: 'settings', label: 'Accessibility', description: 'Make it yours' },
];

function loadPreferences() {
  try {
    const saved = localStorage.getItem('accessbridge-preferences');
    if (!saved) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(saved);
    const validFontSizes = ['normal', 'large', 'extra-large'];
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      fontSize: validFontSizes.includes(parsed.fontSize) ? parsed.fontSize : DEFAULT_PREFERENCES.fontSize,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function NavIcon({ name }) {
  const sharedProps = {
    'aria-hidden': true,
    className: 'nav-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.8',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };

  if (name === 'dashboard') {
    return <svg {...sharedProps}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>;
  }
  if (name === 'learning') {
    return <svg {...sharedProps}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h8" /></svg>;
  }
  return <svg {...sharedProps}><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.7 7.7 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a7.7 7.7 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a7.7 7.7 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a7.7 7.7 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7z" transform="translate(-1 -1) scale(1.08)" /></svg>;
}

function Dashboard({ preferences, backendStatus, isConnected, onNavigate }) {
  const activePreferences = [
    preferences.fontSize !== 'normal' && `Text size: ${preferences.fontSize === 'large' ? 'Large' : 'Extra large'}`,
    preferences.highContrast && 'High contrast',
    preferences.largeTargets && 'Larger targets',
    preferences.simplifiedNavigation && 'Simplified navigation',
    preferences.readAloud && 'Read-aloud available',
  ].filter(Boolean);

  return (
    <section className="page-content" aria-labelledby="dashboard-heading">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">Your space, your pace</p>
          <h1 id="dashboard-heading" tabIndex="-1">Welcome to AccessBridge</h1>
          <p className="page-intro">A calmer place to read, learn and choose how things work for you.</p>
        </div>
        <span className="welcome-mark" aria-hidden="true">A</span>
      </div>

      <div className="dashboard-grid">
        <article className="panel learning-card">
          <div className="card-kicker"><span className="status-dot" aria-hidden="true" /> YOUR LEARNING SPACE</div>
          <h2>Small changes make digital content easier to use.</h2>
          <p>Explore a short lesson about clear communication, read its transcript, then try two quick questions.</p>
          <button className="button button-primary" type="button" onClick={() => onNavigate('learning')}>
            Go to learning <span aria-hidden="true">→</span>
          </button>
          <div className="card-illustration" aria-hidden="true"><span>Aa</span><span className="illustration-line" /><span className="illustration-line short" /><span className="illustration-dot">✓</span></div>
        </article>

        <article className="panel profile-card">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">ADAPTIVE EXPERIENCE</p>
              <h2>Your current setup</h2>
            </div>
            <span className="profile-spark" aria-hidden="true">✳</span>
          </div>
          <p className="profile-intro">Your choices are active across the app.</p>
          {activePreferences.length > 0 ? (
            <ul className="preference-list">
              {activePreferences.map((preference) => <li key={preference}><span aria-hidden="true">✓</span>{preference}</li>)}
            </ul>
          ) : (
            <p className="default-preferences">Standard display settings are active. Choose what feels right for you.</p>
          )}
          <button className="text-button" type="button" onClick={() => onNavigate('settings')}>
            Adjust your settings <span aria-hidden="true">→</span>
          </button>
        </article>

        <article className="panel dashboard-tip dashboard-optional">
          <div className="icon-tile icon-tile-peach" aria-hidden="true">✦</div>
          <div>
            <p className="eyebrow">A NOTE FOR YOU</p>
            <h2>You are in control</h2>
            <p>Try different preferences and keep the combination that works best for you. There is no single right setup.</p>
          </div>
        </article>

        <article className="panel connection-card">
          <div className="connection-heading">
            <span className={`connection-indicator${isConnected ? ' connected' : ''}`} aria-hidden="true" />
            <h2>Service status</h2>
          </div>
          <p className="connection-status">{backendStatus}</p>
          <p className="optional-detail">The learning content is available in this app; this status checks the project API.</p>
        </article>
      </div>
    </section>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [preferences, setPreferences] = useState(loadPreferences);
  const [saveMessage, setSaveMessage] = useState('');
  const [backendStatus, setBackendStatus] = useState('Checking the project API…');
  const [isConnected, setIsConnected] = useState(false);
  const [user, setUser] = useState(null);
  const [authStatus, setAuthStatus] = useState('checking');
  const [authError, setAuthError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);
  const [profileStatus, setProfileStatus] = useState('checking');
  const previousPage = useRef(activePage);
  const activeUserIdRef = useRef(null);
  const profileLoadSequenceRef = useRef(0);
  const profileSaveSequenceRef = useRef(0);
  const lastSavedProfileRef = useRef('');

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.fontSize = preferences.fontSize;
    root.dataset.highContrast = String(preferences.highContrast);
    root.dataset.largeTargets = String(preferences.largeTargets);
    root.dataset.simplifiedNavigation = String(preferences.simplifiedNavigation);
  }, [preferences]);

  useEffect(() => {
    if (profileStatus === 'guest') {
      try {
        localStorage.setItem('accessbridge-preferences', JSON.stringify(preferences));
      } catch {
        setSaveMessage('Preferences are active for this visit but could not be saved in this browser.');
      }
      return undefined;
    }

    if (profileStatus !== 'loaded') return undefined;

    const serializedPreferences = JSON.stringify(preferences);
    if (serializedPreferences === lastSavedProfileRef.current) return undefined;

    const userId = activeUserIdRef.current;
    if (!userId) return undefined;

    const saveSequence = ++profileSaveSequenceRef.current;
    setSaveMessage('Saving your preferences…');

    const timeoutId = window.setTimeout(async () => {
      try {
        await updateAccessibilityProfile(preferences);
        if (
          activeUserIdRef.current !== userId
          || profileSaveSequenceRef.current !== saveSequence
        ) return;

        lastSavedProfileRef.current = serializedPreferences;
        setSaveMessage('Your preferences are saved to your account.');
      } catch (error) {
        if (
          activeUserIdRef.current !== userId
          || profileSaveSequenceRef.current !== saveSequence
        ) return;

        setSaveMessage(error.status
          ? 'Could not save your preferences. Please try again.'
          : 'Could not reach the server. Your preferences could not be saved.');
      }
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [preferences, profileStatus]);

  async function loadProfileForUser(authenticatedUser) {
    const userId = authenticatedUser.id;
    const loadSequence = ++profileLoadSequenceRef.current;
    ++profileSaveSequenceRef.current;
    activeUserIdRef.current = userId;
    setProfileStatus('loading');
    setSaveMessage('Loading your saved preferences…');

    try {
      const result = await getAccessibilityProfile();
      if (
        activeUserIdRef.current !== userId
        || profileLoadSequenceRef.current !== loadSequence
      ) return;

      const loadedPreferences = result.profile;
      lastSavedProfileRef.current = JSON.stringify(loadedPreferences);
      setPreferences(loadedPreferences);
      setProfileStatus('loaded');
      setSaveMessage('Your account preferences are loaded.');
    } catch (error) {
      if (
        activeUserIdRef.current !== userId
        || profileLoadSequenceRef.current !== loadSequence
      ) return;

      setProfileStatus('error');
      setSaveMessage(error.status === 401
        ? 'Your session ended before preferences could be loaded.'
        : 'Could not load your account preferences. Database saving is paused.');
    }
  }

  useEffect(() => {
    let isMounted = true;
    getCurrentUser()
      .then((result) => {
        if (!isMounted) return;
        setUser(result.user);
        setAuthStatus('authenticated');
        setAuthError('');
        void loadProfileForUser(result.user);
      })
      .catch((error) => {
        if (!isMounted) return;
        ++profileLoadSequenceRef.current;
        ++profileSaveSequenceRef.current;
        activeUserIdRef.current = null;
        setUser(null);
        if (error.status === 401) {
          setAuthStatus('anonymous');
          setAuthError('');
          setProfileStatus('guest');
          setPreferences(loadPreferences());
          setSaveMessage('Your preferences are saved on this device.');
        } else {
          setAuthStatus('error');
          setAuthError('Could not check your sign-in status. Try again.');
          setProfileStatus('error');
          setSaveMessage('Could not check sign-in status. Database saving is paused.');
        }
      });
    return () => { isMounted = false; };
  }, [sessionCheckAttempt]);

  useEffect(() => {
    let isMounted = true;
    getHealth()
      .then((result) => {
        if (!isMounted) return;
        setBackendStatus(result.message);
        setIsConnected(true);
      })
      .catch(() => {
        if (!isMounted) return;
        setBackendStatus('Backend or database is unavailable. Check the server and database settings.');
        setIsConnected(false);
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    if (previousPage.current === activePage) return;
    previousPage.current = activePage;
    document.querySelector('.main-content h1')?.focus();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [activePage]);

  function updatePreference(name, value) {
    setPreferences((current) => ({ ...current, [name]: value }));

    if (profileStatus === 'guest') {
      setSaveMessage('Your preference changed and is saved on this device.');
    }
  }

  function resetPreferences() {
    setPreferences({ ...DEFAULT_PREFERENCES });
    setSaveMessage(profileStatus === 'guest'
      ? 'Preferences reset to the defaults and saved on this device.'
      : profileStatus === 'loaded'
        ? 'Preferences reset to the defaults.'
        : 'Preferences reset to the defaults. Account preferences are not ready to save.');
  }

  function navigateTo(page) {
    setActivePage(page);
  }

  function handleAuthenticated(authenticatedUser) {
    setUser(authenticatedUser);
    setAuthStatus('authenticated');
    setAuthError('');
    setAccountNotice('');
    setActivePage('dashboard');
    void loadProfileForUser(authenticatedUser);
  }

  function handleRegistrationComplete() {
    ++profileLoadSequenceRef.current;
    ++profileSaveSequenceRef.current;
    activeUserIdRef.current = null;
    setUser(null);
    setAuthStatus('anonymous');
    setProfileStatus('guest');
    setPreferences(loadPreferences());
    setSaveMessage('Your preferences are saved on this device.');
    setAccountNotice('Your account was created, but automatic sign-in did not complete. Please sign in.');
    setActivePage('dashboard');
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    setLogoutError('');

    try {
      await logoutUser();
      ++profileLoadSequenceRef.current;
      ++profileSaveSequenceRef.current;
      activeUserIdRef.current = null;
      setUser(null);
      setAuthStatus('anonymous');
      setProfileStatus('guest');
      setPreferences(loadPreferences());
      setSaveMessage('You have signed out. Your device preferences are active.');
      setAccountNotice('You have signed out.');
      setActivePage('dashboard');
    } catch (error) {
      setLogoutError(error.status
        ? error.message
        : 'Unable to reach the server. Please try again.');
    } finally {
      setIsLoggingOut(false);
    }
  }

  const pageTitle = activePage === 'login'
    ? 'Sign in'
    : activePage === 'register'
      ? 'Create account'
      : NAV_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand" href="#main-content" onClick={(event) => { event.preventDefault(); navigateTo('dashboard'); }} aria-label="AccessBridge home">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span className="brand-name">access<span>bridge</span></span>
        </a>
        <p className="sidebar-label">YOUR SPACE</p>
        <nav className="primary-nav" aria-label="Main menu">
          {NAV_ITEMS.map((item) => (
            <button
              className={`nav-link${activePage === item.id ? ' active' : ''}`}
              key={item.id}
              type="button"
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => navigateTo(item.id)}
            >
              <NavIcon name={item.id} />
              <span className="nav-link-copy">
                <span>{item.label}</span>
                <span className="nav-description">{item.description}</span>
              </span>
              {activePage === item.id && <span className="active-indicator" aria-hidden="true" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-assist dashboard-optional">
            <span className="assist-icon" aria-hidden="true">✦</span>
            <p>Made to meet you where you are.</p>
            <span>Adjust any setting at any time.</span>
          </div>
          <div className="backend-mini-status" role="status" aria-live="polite">
            <span className={`connection-indicator${isConnected ? ' connected' : ''}`} aria-hidden="true" />
            <span>{isConnected ? 'Services online' : 'Checking services'}</span>
          </div>
          <p className="sidebar-footer">ACCESSIBILITY, YOUR WAY</p>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb"><span>AccessBridge</span><span aria-hidden="true">/</span><span aria-current="page">{pageTitle}</span></div>
          <div className="topbar-right">
            <span className="topbar-message">A little more comfortable, every day</span>
            {authStatus === 'checking' ? (
              <span className="auth-mini-status" role="status">Checking sign-in…</span>
            ) : authStatus === 'authenticated' ? (
              <>
                <span className="account-email" title={user.email}>{user.email}</span>
                <button className="button button-secondary account-action" type="button" onClick={handleLogout} disabled={isLoggingOut}>
                  {isLoggingOut ? 'Signing out…' : 'Sign out'}
                </button>
                {logoutError && <span className="auth-mini-error" role="alert">{logoutError}</span>}
              </>
            ) : (
              <>
                {authStatus === 'error' && (
                  <>
                    <span className="auth-mini-error" role="status">{authError}</span>
                    <button
                      className="text-button account-retry"
                      type="button"
                      onClick={() => {
                        setAuthStatus('checking');
                        setAuthError('');
                        setSessionCheckAttempt((attempt) => attempt + 1);
                      }}
                    >
                      Retry
                    </button>
                  </>
                )}
                <button className="button button-secondary account-action" type="button" onClick={() => navigateTo('login')}>
                  Sign in
                </button>
                <button className="button button-primary account-action" type="button" onClick={() => navigateTo('register')}>
                  Create account
                </button>
              </>
            )}
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex="-1">
          {activePage === 'dashboard' && accountNotice && (
            <p className="auth-notice" role="status" aria-live="polite">{accountNotice}</p>
          )}
          {activePage === 'dashboard' && (
            <Dashboard
              preferences={preferences}
              backendStatus={backendStatus}
              isConnected={isConnected}
              onNavigate={navigateTo}
            />
          )}
          {activePage === 'learning' && <LearningWorkspace readAloudEnabled={preferences.readAloud} />}
          {activePage === 'settings' && (
            <SettingsPanel
              preferences={preferences}
              onChange={updatePreference}
              onReset={resetPreferences}
              saveMessage={saveMessage}
              isSignedIn={authStatus === 'authenticated'}
            />
          )}
          {(activePage === 'login' || activePage === 'register') && (
            <AuthPage
              key={activePage}
              mode={activePage}
              onAuthenticated={handleAuthenticated}
              onRegistrationComplete={handleRegistrationComplete}
              onModeChange={navigateTo}
            />
          )}
        </main>
      </div>
    </div>
  );
}
