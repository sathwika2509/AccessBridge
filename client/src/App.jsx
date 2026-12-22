import { useEffect, useRef, useState } from 'react';
import {
  getAccessibilityProfile,
  getCurrentUser,
  getHealth,
  getLearningMaterials,
  logoutUser,
  updateAccessibilityProfile,
} from './api.js';
import AuthPage from './AuthPage.jsx';
import LearningWorkspace from './LearningWorkspace.jsx';
import SettingsPanel from './SettingsPanel.jsx';
import DocumentStudio from './DocumentStudio.jsx';

const DEFAULT_PREFERENCES = {
  fontSize: 'normal',
  highContrast: false,
  largeTargets: false,
  simplifiedNavigation: false,
  readAloud: true,
  lineSpacing: 'normal',
  letterSpacing: 'normal',
  readingWidth: 'comfortable',
  distractionFree: false,
  speechRate: 1,
};

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', description: 'Your overview' },
  { id: 'learning', label: 'Learning', description: 'Read and practise' },
  { id: 'studio', label: 'Document Studio', description: 'Upload and read' },
  { id: 'settings', label: 'Accessibility', description: 'Make it yours' },
];

function loadPreferences() {
  try {
    const saved = localStorage.getItem('accessbridge-preferences');
    if (!saved) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(saved);
    const validFontSizes = ['normal', 'large', 'extra-large'];
    const validLineSpacing = ['normal', 'relaxed', 'wide'];
    const validLetterSpacing = ['normal', 'wide', 'extra-wide'];
    const validReadingWidths = ['narrow', 'comfortable', 'wide'];
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      fontSize: validFontSizes.includes(parsed.fontSize) ? parsed.fontSize : DEFAULT_PREFERENCES.fontSize,
      lineSpacing: validLineSpacing.includes(parsed.lineSpacing) ? parsed.lineSpacing : DEFAULT_PREFERENCES.lineSpacing,
      letterSpacing: validLetterSpacing.includes(parsed.letterSpacing) ? parsed.letterSpacing : DEFAULT_PREFERENCES.letterSpacing,
      readingWidth: validReadingWidths.includes(parsed.readingWidth) ? parsed.readingWidth : DEFAULT_PREFERENCES.readingWidth,
      distractionFree: typeof parsed.distractionFree === 'boolean' ? parsed.distractionFree : DEFAULT_PREFERENCES.distractionFree,
      speechRate: typeof parsed.speechRate === 'number' && parsed.speechRate >= 0.5 && parsed.speechRate <= 2
        ? parsed.speechRate
        : DEFAULT_PREFERENCES.speechRate,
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
  if (name === 'studio') {
    return <svg {...sharedProps}><path d="M14.5 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5z" /><path d="M14.5 3v5.5H20M8 12h8M8 16h6" /></svg>;
  }
  return <svg {...sharedProps}><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.7 7.7 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a7.7 7.7 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a7.7 7.7 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a7.7 7.7 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7z" transform="translate(-1 -1) scale(1.08)" /></svg>;
}

function Dashboard({ preferences, isConnected, onNavigate, user, authStatus }) {
  const [materials, setMaterials] = useState([]);
  const [learningLoading, setLearningLoading] = useState(true);
  const [learningError, setLearningError] = useState('');

  useEffect(() => {
    let isMounted = true;
    setLearningLoading(true);
    setLearningError('');

    getLearningMaterials()
      .then((result) => {
        if (!isMounted) return;
        setMaterials(result.learningMaterials ?? []);
      })
      .catch((error) => {
        if (!isMounted) return;
        setLearningError(error.message || 'Could not load the learning library.');
      })
      .finally(() => {
        if (isMounted) setLearningLoading(false);
      });

    return () => { isMounted = false; };
  }, []);

  const featuredMaterial = materials[0];
  const displayName = user?.email?.split('@')[0] || '';
  const fontSizeLabel = preferences.fontSize === 'extra-large'
    ? 'Extra large'
    : preferences.fontSize === 'large'
      ? 'Large'
      : 'Normal';

  const preferenceItems = [
    { label: 'Text size', value: fontSizeLabel },
    { label: 'High contrast', value: preferences.highContrast ? 'On' : 'Off' },
    { label: 'Large targets', value: preferences.largeTargets ? 'On' : 'Off' },
    { label: 'Simplified navigation', value: preferences.simplifiedNavigation ? 'On' : 'Off' },
    { label: 'Read aloud', value: preferences.readAloud ? 'On' : 'Off' },
    { label: 'Line spacing', value: preferences.lineSpacing },
    { label: 'Letter spacing', value: preferences.letterSpacing },
    { label: 'Reading width', value: preferences.readingWidth },
  ];

  return (
    <section className="page-content dashboard-page" aria-labelledby="dashboard-heading">
      <div className="dashboard-welcome">
        <div>
          <p className="eyebrow">{authStatus === 'authenticated' ? 'Your personalised workspace' : 'Welcome to AccessBridge'}</p>
          <h1 id="dashboard-heading" tabIndex="-1">
            {authStatus === 'authenticated' && displayName
              ? `Welcome back, ${displayName}`
              : 'Welcome to your learning space'}
          </h1>
          <p className="page-intro">Continue a lesson or adjust the way AccessBridge works for you.</p>
        </div>
        <div className="dashboard-service-status" role="status">
          <span className={`connection-indicator${isConnected ? ' connected' : ''}`} aria-hidden="true" />
          <span>{isConnected ? 'Services available' : 'Checking services'}</span>
        </div>
      </div>

      <div className="dashboard-layout">
        <article className="panel continue-learning-card" aria-labelledby="continue-learning-heading">
          <div className="continue-card-heading">
            <p className="eyebrow">Continue learning</p>
            <span className="continue-card-icon" aria-hidden="true"><NavIcon name="learning" /></span>
          </div>

          {learningLoading ? (
            <p className="dashboard-loading" role="status">Loading your learning library…</p>
          ) : learningError ? (
            <div className="dashboard-learning-error" role="alert">
              <p>{learningError}</p>
              <button className="button button-secondary" type="button" onClick={() => onNavigate('learning')}>
                Open learning workspace
              </button>
            </div>
          ) : featuredMaterial ? (
            <>
              <div className="continue-card-content">
                <span className="lesson-category">{featuredMaterial.category}</span>
                <h2 id="continue-learning-heading">{featuredMaterial.title}</h2>
                <p>{featuredMaterial.introduction}</p>
                <span className="dashboard-reading-time"><span aria-hidden="true">◷</span> {featuredMaterial.reading_minutes} minute read</span>
              </div>
              <button className="button button-primary continue-button" type="button" onClick={() => onNavigate('learning')}>
                Continue learning <span aria-hidden="true">→</span>
              </button>
            </>
          ) : (
            <div>
              <h2 id="continue-learning-heading">No lessons are available yet</h2>
              <p>Learning content can be loaded from the database in the workspace.</p>
              <button className="button button-secondary" type="button" onClick={() => onNavigate('learning')}>
                Open learning workspace
              </button>
            </div>
          )}
        </article>

        <aside className="panel preference-summary" aria-labelledby="preferences-heading">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Adaptive experience</p>
              <h2 id="preferences-heading">Your setup</h2>
            </div>
            <span className="preference-state" aria-label={authStatus === 'authenticated' ? 'Saved to account' : 'Saved on this device'}>
              {authStatus === 'authenticated' ? 'Account' : 'Device'}
            </span>
          </div>

          <dl className="preference-summary-list">
            {preferenceItems.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>

          <button className="button button-secondary preferences-button" type="button" onClick={() => onNavigate('settings')}>
            Adjust accessibility settings <span aria-hidden="true">→</span>
          </button>
        </aside>

        <section className="quick-actions" aria-labelledby="quick-actions-heading">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Quick actions</p>
              <h2 id="quick-actions-heading">What would you like to do?</h2>
            </div>
          </div>

          <div className="quick-action-grid">
            <button className="quick-action" type="button" onClick={() => onNavigate('learning')}>
              <span className="quick-action-icon" aria-hidden="true"><NavIcon name="learning" /></span>
              <span>
                <strong>Open learning</strong>
                <small>Read lessons and complete exercises</small>
              </span>
              <span className="quick-action-arrow" aria-hidden="true">→</span>
            </button>

            <button className="quick-action" type="button" onClick={() => onNavigate('settings')}>
              <span className="quick-action-icon" aria-hidden="true"><NavIcon name="settings" /></span>
              <span>
                <strong>Accessibility settings</strong>
                <small>Change how the interface works</small>
              </span>
              <span className="quick-action-arrow" aria-hidden="true">→</span>
            </button>

            {authStatus !== 'authenticated' && (
              <button className="quick-action" type="button" onClick={() => onNavigate('login')}>
                <span className="quick-action-icon" aria-hidden="true">↗</span>
                <span>
                  <strong>Sign in</strong>
                  <small>Load your saved account preferences</small>
                </span>
                <span className="quick-action-arrow" aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </section>

        <article className="panel dashboard-support" aria-labelledby="support-heading">
          <p className="eyebrow">Built for individual needs</p>
          <h2 id="support-heading">Your preferences stay visible and adjustable</h2>
          <p>AccessBridge can be changed at any time. The setup above reflects the options currently active on this page.</p>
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
  const focusHeadingAfterAuthActionRef = useRef(false);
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
    root.dataset.lineSpacing = preferences.lineSpacing;
    root.dataset.letterSpacing = preferences.letterSpacing;
    root.dataset.readingWidth = preferences.readingWidth;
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

      const loadedPreferences = {
        ...DEFAULT_PREFERENCES,
        ...result.profile,
      };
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
    const pageChanged = previousPage.current !== activePage;
    if (!pageChanged && !focusHeadingAfterAuthActionRef.current) return;
    previousPage.current = activePage;
    focusHeadingAfterAuthActionRef.current = false;
    document.querySelector('.main-content h1')?.focus();
    if (!pageChanged) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [activePage, authStatus]);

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
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError('');

    try {
      await logoutUser();
      focusHeadingAfterAuthActionRef.current = true;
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
                <button className="button button-secondary account-action" type="button" onClick={handleLogout} aria-disabled={isLoggingOut}>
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
                        focusHeadingAfterAuthActionRef.current = true;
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
              user={user}
              authStatus={authStatus}
            />
          )}
          {activePage === 'studio' && (
            <DocumentStudio
              readingPreferences={preferences}
              readAloudEnabled={preferences.readAloud}
            />
          )}
          {activePage === 'learning' && (
            <LearningWorkspace
              readAloudEnabled={preferences.readAloud}
              readingPreferences={preferences}
              onReadingPreferenceChange={updatePreference}
            />
          )}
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
