import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  Key,
  LogOut,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  Settings,
  HelpCircle,
  Copy,
  Check,
  Database,
  Mail,
  Lock,
  User,
  Cloud,
  CloudCheck,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { UserProfile } from '../types';
import {
  getGoogleClientId,
  saveGoogleClientId,
  parseJwt,
  createProfileFromGoogleJwt,
  createDemoUserProfile,
} from '../utils/auth';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  isSupabaseConfigured,
  testSupabaseConnection,
  supabaseSignInWithGoogle,
  supabaseSignInWithEmail,
  supabaseSignUpWithEmail,
} from '../services/supabase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onLogin: (user: UserProfile) => void;
  onLogout: () => void;
  theme: 'dark' | 'light';
  onSyncCloud?: () => Promise<void>;
  isSyncing?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onLogin,
  onLogout,
  theme,
  onSyncCloud,
  isSyncing = false,
}) => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'signin' | 'database'>('signin');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');

  // Supabase Configuration State
  const initialConfig = getSupabaseConfig();
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(initialConfig.url);
  const [supabaseAnonKeyInput, setSupabaseAnonKeyInput] = useState(initialConfig.anonKey);
  const [clientIdInput, setClientIdInput] = useState(() => getGoogleClientId());

  // Connection testing state
  const [connectionStatus, setConnectionStatus] = useState<{
    tested: boolean;
    success: boolean;
    message: string;
    loading: boolean;
  }>({
    tested: false,
    success: false,
    message: '',
    loading: false,
  });

  // Email/Password form state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [fullNameInput, setFullNameInput] = useState('');
  const [emailAuthLoading, setEmailAuthLoading] = useState(false);
  const [emailAuthError, setEmailAuthError] = useState<string | null>(null);
  const [emailAuthSuccess, setEmailAuthSuccess] = useState<string | null>(null);

  // Quick Demo form state
  const [customName, setCustomName] = useState('Shaiyam Jain');
  const [customEmail, setCustomEmail] = useState('shaiyamjain7987@gmail.com');

  // UI state
  const [isSavedNotice, setIsSavedNotice] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [isGsiLoaded, setIsGsiLoaded] = useState(false);

  const googleButtonContainerRef = useRef<HTMLDivElement | null>(null);

  // Check if Google GSI is loaded
  useEffect(() => {
    const checkGsi = () => {
      if (typeof window !== 'undefined' && window.google?.accounts?.id) {
        setIsGsiLoaded(true);
      }
    };
    checkGsi();
    const timer = setInterval(checkGsi, 500);
    return () => clearInterval(timer);
  }, []);

  // Initialize and render the official Google Identity Services button if Client ID exists
  useEffect(() => {
    if (!isOpen || user || !isGsiLoaded) return;

    const currentClientId = getGoogleClientId();
    if (!currentClientId || !googleButtonContainerRef.current) return;

    try {
      window.google?.accounts.id.initialize({
        client_id: currentClientId,
        callback: (response) => {
          if (response.credential) {
            const payload = parseJwt(response.credential);
            if (payload) {
              const profile = createProfileFromGoogleJwt(payload);
              onLogin(profile);
              onClose();
            }
          }
        },
      });

      googleButtonContainerRef.current.innerHTML = '';
      window.google?.accounts.id.renderButton(googleButtonContainerRef.current, {
        type: 'standard',
        theme: theme === 'dark' ? 'filled_black' : 'outline',
        size: 'large',
        text: 'signin_with',
        shape: 'pill',
        logo_alignment: 'left',
        width: 280,
      });
    } catch (err) {
      console.warn('Google Identity Services render error:', err);
    }
  }, [isOpen, user, isGsiLoaded, theme, clientIdInput]);

  if (!isOpen) return null;

  const currentClientId = getGoogleClientId();
  const supabaseReady = isSupabaseConfigured();

  const handleSaveConfigs = (e: React.FormEvent) => {
    e.preventDefault();
    saveSupabaseConfig(supabaseUrlInput, supabaseAnonKeyInput);
    saveGoogleClientId(clientIdInput);
    setIsSavedNotice(true);
    setTimeout(() => {
      setIsSavedNotice(false);
    }, 2000);
  };

  const handleTestConnection = async () => {
    // Save current values first
    saveSupabaseConfig(supabaseUrlInput, supabaseAnonKeyInput);
    setConnectionStatus({ tested: false, success: false, message: '', loading: true });
    const res = await testSupabaseConnection();
    setConnectionStatus({
      tested: true,
      success: res.success,
      message: res.message,
      loading: false,
    });
  };

  const handleGoogleOAuthLogin = async () => {
    if (supabaseReady) {
      const { error } = await supabaseSignInWithGoogle();
      if (error) {
        setEmailAuthError(error.message);
      }
    } else if (currentClientId) {
      // Trigger Google prompt if available
      window.google?.accounts.id.prompt();
    } else {
      // Fallback demo login
      handleQuickDemoLogin();
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailAuthError(null);
    setEmailAuthSuccess(null);

    if (!supabaseReady) {
      setEmailAuthError('Please configure your Supabase Project URL and Anon Key in Database Settings first.');
      setActiveTab('database');
      return;
    }

    if (!emailInput || !passwordInput) {
      setEmailAuthError('Please provide both email and password.');
      return;
    }

    setEmailAuthLoading(true);

    if (authMode === 'signin') {
      const { user: authedUser, error } = await supabaseSignInWithEmail(emailInput, passwordInput);
      setEmailAuthLoading(false);
      if (error) {
        setEmailAuthError(error);
      } else if (authedUser) {
        onLogin(authedUser);
        onClose();
      }
    } else {
      const { user: authedUser, error, message } = await supabaseSignUpWithEmail(
        emailInput,
        passwordInput,
        fullNameInput || emailInput.split('@')[0]
      );
      setEmailAuthLoading(false);
      if (error) {
        setEmailAuthError(error);
      } else if (message) {
        setEmailAuthSuccess(message);
      } else if (authedUser) {
        onLogin(authedUser);
        onClose();
      }
    }
  };

  const handleQuickDemoLogin = () => {
    const demoUser = createDemoUserProfile(customEmail, customName);
    onLogin(demoUser);
    onClose();
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {user ? 'Account & Database Sync' : 'Sign In & Cloud Database'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {supabaseReady
                  ? 'Connected to Supabase PostgreSQL'
                  : 'PostgreSQL database & multi-provider authentication'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveTab(activeTab === 'signin' ? 'database' : 'signin')}
              className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                activeTab === 'database'
                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Supabase Database Settings"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">DB Settings</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {user ? (
            /* ================= LOGGED IN VIEW ================= */
            <div className="space-y-5">
              {/* Profile Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/30 dark:border-emerald-500/20 flex items-center gap-4">
                <div className="relative">
                  {user.picture ? (
                    <img
                      src={user.picture}
                      alt={user.name}
                      className="w-16 h-16 rounded-2xl object-cover ring-2 ring-emerald-500/40 shadow-md"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-extrabold text-xl ring-2 ring-emerald-500/40 shadow-md">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 flex items-center justify-center">
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {user.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                      {user.provider === 'google' ? 'Google OAuth' : 'Supabase User'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                    {user.email}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                    User ID: <span className="font-mono">{user.id.slice(0, 12)}...</span>
                  </p>
                </div>
              </div>

              {/* Cloud Sync Status Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-emerald-500" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Cloud Database Sync
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                    {supabaseReady ? 'Supabase Active' : 'Local Cache Active'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {supabaseReady
                    ? 'Your study logs, subjects, notes, supplements, and life field hours sync directly to your Supabase PostgreSQL tables with Row-Level Security.'
                    : 'Connect your Supabase project in the DB Settings tab to persist your data to a cloud PostgreSQL database.'}
                </p>

                {onSyncCloud && (
                  <button
                    onClick={onSyncCloud}
                    disabled={isSyncing || !supabaseReady}
                    className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing with Supabase...' : 'Sync Data to Cloud Now'}</span>
                  </button>
                )}
              </div>

              {/* Actions */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab('database');
                  }}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>DB Settings</span>
                </button>
              </div>
            </div>
          ) : activeTab === 'signin' ? (
            /* ================= SIGN IN / SIGN UP TAB ================= */
            <div className="space-y-5">
              {/* Auth Mode Toggle (Sign In vs Sign Up) */}
              <div className="flex p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setEmailAuthError(null);
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setEmailAuthError(null);
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Google 1-Click Sign-In */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleGoogleOAuthLogin}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-3 transition-all cursor-pointer shadow-xs"
                >
                  {/* Google Multicolor SVG */}
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                {/* Google GSI container fallback */}
                <div ref={googleButtonContainerRef} className="flex justify-center" />
              </div>

              {/* Divider */}
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
                <span className="flex-shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Or with Email & Password
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
              </div>

              {/* Email & Password Form */}
              <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                        placeholder="Shaiyam Jain"
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="student@gmail.com"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {emailAuthError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{emailAuthError}</span>
                  </div>
                )}

                {emailAuthSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{emailAuthSuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={emailAuthLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                >
                  {emailAuthLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{authMode === 'signin' ? 'Signing In...' : 'Creating Account...'}</span>
                    </>
                  ) : (
                    <span>{authMode === 'signin' ? 'Sign In to Account' : 'Create Supabase Account'}</span>
                  )}
                </button>
              </form>

              {/* Instant Demo Preview Option */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    Instant Demo Mode
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Test the app locally without database credentials
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickDemoLogin}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold shrink-0 transition-colors cursor-pointer"
                >
                  Quick Enter
                </button>
              </div>
            </div>
          ) : (
            /* ================= DATABASE & SUPABASE SETTINGS TAB ================= */
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-500" />
                    <span>Supabase PostgreSQL Settings</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Connect your free Supabase cloud database to persist all data
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('signin')}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Back to Sign In
                </button>
              </div>

              {/* Supabase Config Form */}
              <form onSubmit={handleSaveConfigs} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={supabaseUrlInput}
                    onChange={(e) => setSupabaseUrlInput(e.target.value)}
                    placeholder="https://xyzcompany.supabase.co"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Supabase Anon Public API Key
                  </label>
                  <input
                    type="text"
                    value={supabaseAnonKeyInput}
                    onChange={(e) => setSupabaseAnonKeyInput(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Google OAuth Client ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={clientIdInput}
                    onChange={(e) => setClientIdInput(e.target.value)}
                    placeholder="e.g. 123456789-abcdef.apps.googleusercontent.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Save Config</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={connectionStatus.loading || !supabaseUrlInput}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${connectionStatus.loading ? 'animate-spin' : ''}`} />
                      <span>Test Connection</span>
                    </button>
                  </div>

                  {isSavedNotice && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
                      <Check className="w-3.5 h-3.5" /> Saved!
                    </span>
                  )}
                </div>

                {connectionStatus.tested && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-start gap-2 animate-in fade-in ${
                      connectionStatus.success
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    {connectionStatus.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    )}
                    <span>{connectionStatus.message}</span>
                  </div>
                )}
              </form>

              {/* Step-by-Step Supabase Setup Guide */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <HelpCircle className="w-4 h-4 text-emerald-500" />
                    <span>How to Setup Your Free Supabase Database:</span>
                  </div>

                  <a
                    href="https://supabase.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold underline inline-flex items-center gap-1"
                  >
                    Open Supabase
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Create a free account and project at{' '}
                    <a
                      href="https://supabase.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 font-semibold"
                    >
                      supabase.com
                    </a>.
                  </li>
                  <li>
                    Navigate to <strong>SQL Editor</strong> &rarr; <strong>New Query</strong>.
                  </li>
                  <li>
                    Paste the contents of{' '}
                    <code className="text-emerald-600 dark:text-emerald-400 font-mono">
                      supabase_schema.sql
                    </code>{' '}
                    (in project root) and click <strong>RUN</strong>.
                    <div className="mt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy('supabase_schema.sql', 'schema')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-200/80 dark:bg-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                      >
                        {copiedText === 'schema' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>Schema file is located at ./supabase_schema.sql</span>
                      </button>
                    </div>
                  </li>
                  <li>
                    Go to <strong>Project Settings</strong> &rarr; <strong>API</strong> and copy:
                    <ul className="list-disc list-inside pl-4 mt-1 space-y-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <li>Project URL</li>
                      <li>anon / public Key</li>
                    </ul>
                  </li>
                  <li>Paste them in the fields above and click <strong>Save Config</strong>!</li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
