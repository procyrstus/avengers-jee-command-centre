import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Cpu,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  RotateCcw,
  ScrollText,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HERO_THEMES } from './components/HeroBanner';
import { LofiPlayer } from './components/LofiPlayer';
import { SwingingSpiderMan } from './components/SwingingSpiderMan';
import { OverviewView } from './components/OverviewView';
import { RevisionView } from './components/RevisionView';
import { StudySectionView } from './components/StudySectionView';
import { PyqTrackerView } from './components/PyqTrackerView';
import { DoubtNoterView } from './components/DoubtNoterView';
import {
  JarvisView,
  type JarvisMessage,
  type JarvisPrefill,
} from './components/JarvisView';
import { MockAnalyticsView } from './components/MockAnalyticsView';
import { LokiChroniclesView } from './components/LokiChroniclesView';
import { DoomProtocolLanding } from './components/DoomProtocolLanding';
import { CharacterEntryOverlay } from './components/CharacterEntryOverlay';
import { MiniAvengersPermit } from './components/AvengersPermitCard';
import { AvengersOnboardingModal } from './components/AvengersOnboardingModal';
import { AvengersProfilePanel } from './components/AvengersProfilePanel';
import { calculateClearanceProgress } from './lib/membership';
import { useStudyStore } from './hooks/useStudyStore';
import type { NavSection, Subject } from './types/jee';

type IntroPreference = 'always' | 'once' | 'skip';

const JARVIS_STORAGE_KEY = 'avengers_jee_jarvis_v1';
const SPIDEY_STORAGE_KEY = 'avengers_jee_spidey_v1';
const INTRO_PREF_STORAGE_KEY = 'avengers_jee_intro_pref_v1';
const INTRO_SEEN_STORAGE_KEY = 'avengers_jee_intro_seen_v1';
const ENTRY_ANIMS_STORAGE_KEY = 'avengers_jee_entry_anims_v1';
const ENTRY_SOUND_STORAGE_KEY = 'avengers_jee_entry_sfx_v1';

function loadIntroPreference(): IntroPreference {
  try {
    const saved = localStorage.getItem(INTRO_PREF_STORAGE_KEY);
    if (saved === 'always' || saved === 'once' || saved === 'skip') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'always';
}

function shouldShowIntroOnBoot(pref: IntroPreference): boolean {
  if (pref === 'skip') return false;
  if (pref === 'once') {
    try {
      return localStorage.getItem(INTRO_SEEN_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  }
  return true;
}

const NAV_ITEMS: { id: NavSection; label: string; hero: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Study Tracker', hero: 'Iron Man', icon: LayoutDashboard },
  { id: 'revision', label: 'Revision Plan', hero: 'Doctor Strange', icon: CalendarClock },
  { id: 'study', label: 'Study Section', hero: 'Captain America', icon: BookOpen },
  { id: 'pyq', label: 'PYQ Chapters', hero: 'Thor', icon: CheckSquare },
  { id: 'doubts', label: 'Doubt Noter', hero: 'Spider-Man', icon: HelpCircle },
  { id: 'jarvis', label: 'Ask J.A.R.V.I.S.', hero: 'Stark AI', icon: Cpu },
  { id: 'mocks', label: 'Mock Analytics', hero: 'Hulk', icon: BarChart3 },
  { id: 'loki', label: 'The Chronicles', hero: 'Loki', icon: ScrollText },
];

function loadJarvisHistory(): JarvisMessage[] {
  try {
    const raw = localStorage.getItem(JARVIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is JarvisMessage =>
          m &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .slice(-40);
  } catch {
    return [];
  }
}

function WorkspaceShell() {
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [jarvisMessages, setJarvisMessages] = useState<JarvisMessage[]>(() => loadJarvisHistory());
  const [jarvisPrefill, setJarvisPrefill] = useState<JarvisPrefill | null>(null);
  const [introPref, setIntroPref] = useState<IntroPreference>(() => loadIntroPreference());
  const [showIntro, setShowIntro] = useState<boolean>(() => shouldShowIntroOnBoot(loadIntroPreference()));
  const enterAfterSignInRef = useRef(false);

  const [entryAnimsEnabled, setEntryAnimsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ENTRY_ANIMS_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [entrySoundEnabled, setEntrySoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(ENTRY_SOUND_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [activeEntry, setActiveEntry] = useState<{ section: NavSection; key: number } | null>(null);

  const [spideyEnabled, setSpideyEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SPIDEY_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SPIDEY_STORAGE_KEY, String(spideyEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [spideyEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(ENTRY_ANIMS_STORAGE_KEY, String(entryAnimsEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [entryAnimsEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(ENTRY_SOUND_STORAGE_KEY, String(entrySoundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [entrySoundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(INTRO_PREF_STORAGE_KEY, introPref);
    } catch {
      // Ignore storage errors
    }
  }, [introPref]);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [profilePanelOpen, setProfilePanelOpen] = useState(false);
  const lastSyncedLevelRef = useRef<number | null>(null);

  const store = useStudyStore();
  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];
  const activeTheme = HERO_THEMES[section];

  const memberStats = useMemo(() => {
    const progressValues = Object.values(store.pyqProgress);
    return {
      totalStudyHours: Math.max(0, store.settings.totalStudyMinutes / 60),
      chaptersCompleted: progressValues.filter((p) => p.completed).length,
      pyqsSolved: progressValues.reduce((sum, p) => sum + (p.solvedCount || 0), 0),
      mocksCompleted: store.mockTests.length,
    };
  }, [store.mockTests.length, store.pyqProgress, store.settings.totalStudyMinutes]);

  const clearance = useMemo(() => calculateClearanceProgress(memberStats), [memberStats]);

  // Open onboarding once profile finishes loading for an authenticated user who hasn't completed setup
  useEffect(() => {
    if (!store.user) {
      setShowOnboarding(false);
      setProfilePanelOpen(false);
      lastSyncedLevelRef.current = null;
      return;
    }
    if (!showIntro && store.profileLoaded && !store.memberProfile?.onboardingCompleted) {
      setShowOnboarding(true);
    }
  }, [showIntro, store.memberProfile?.onboardingCompleted, store.profileLoaded, store.user]);

  // Keep stored clearance level in sync when milestone tier advances
  useEffect(() => {
    if (!store.user || !store.memberProfile?.onboardingCompleted || store.syncLoading) return;
    const targetLevel = clearance.current.level;
    if (
      targetLevel !== store.memberProfile.clearanceLevel &&
      lastSyncedLevelRef.current !== targetLevel
    ) {
      lastSyncedLevelRef.current = targetLevel;
      void store.syncClearanceLevel(targetLevel);
    }
  }, [clearance.current.level, store]);

  // Close profile panel with Escape key
  useEffect(() => {
    if (!profilePanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfilePanelOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [profilePanelOpen]);

  const handleSignOutClick = () => {
    setProfilePanelOpen(false);
    setShowOnboarding(false);
    void store.handleSignOut();
  };

  const completeIntro = () => {
    try {
      localStorage.setItem(INTRO_SEEN_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setSection('overview');
    setShowIntro(false);
  };

  // When sign-in is initiated from the Doom Protocol landing screen, enter the Command Centre once authenticated
  useEffect(() => {
    if (enterAfterSignInRef.current && store.user) {
      enterAfterSignInRef.current = false;
      completeIntro();
    }
  }, [store.user]);

  const handleLandingSignIn = async () => {
    enterAfterSignInRef.current = true;
    try {
      await store.handleSignIn();
    } catch {
      enterAfterSignInRef.current = false;
    }
  };

  useEffect(() => {
    try {
      const sanitized = jarvisMessages.slice(-40).map(({ imagePreviewUrl: _omit, ...rest }) => rest);
      localStorage.setItem(JARVIS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }, [jarvisMessages]);

  const navigateToModule = (id: NavSection) => {
    setMobileMenuOpen(false);
    if (id === section) return;
    setSection(id);
    if (entryAnimsEnabled && !showIntro) {
      setActiveEntry({ section: id, key: Date.now() });
    }
  };

  const handleSelectNav = (id: NavSection) => {
    navigateToModule(id);
  };

  const handleAskJarvis = (prompt: string, subject: Subject, autoSend = true) => {
    setJarvisPrefill({
      id: Date.now(),
      prompt,
      subject,
      autoSend,
    });
    navigateToModule('jarvis');
  };

  const handleResetConfirmed = async () => {
    await store.resetAllProgress();
    setConfirmReset(false);
  };

  return (
    <div className="min-h-screen stark-grid-bg text-[#F1F5F9] flex relative">
      {/* Ultra-subtle global HUD scanlines */}
      <div
        className="fixed inset-0 stark-scanlines pointer-events-none z-[1] opacity-60"
        aria-hidden="true"
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 flex-col bg-[#080D16]/88 backdrop-blur-xl border-r border-slate-400/20 shadow-[inset_-1px_0_0_rgba(56,189,248,0.08)] z-30">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-400/15">
          <button
            onClick={() => handleSelectNav('overview')}
            className="font-display text-2xl font-bold tracking-wider text-white cursor-pointer whitespace-nowrap flex items-center gap-2"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]" aria-hidden="true" />
            <span>
              Avengers<span className="text-red-500">JEE</span>
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const itemTheme = HERO_THEMES[item.id];
            return (
              <button
                key={item.id}
                onClick={() => handleSelectNav(item.id)}
                className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left transition-all duration-200 cursor-pointer ${
                  active
                    ? `bg-sky-500/10 text-white border ${itemTheme.accentBorder} shadow-[0_0_18px_-8px_rgba(56,189,248,0.55),inset_0_1px_0_rgba(226,232,240,0.12)]`
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent hover:border-slate-500/25'
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]"
                    aria-hidden="true"
                  />
                )}
                <Icon className={`w-4 h-4 shrink-0 ${active ? itemTheme.accentText : 'text-slate-500'}`} />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight truncate">{item.label}</p>
                  <p className={`text-[11px] leading-tight mt-0.5 truncate ${active ? itemTheme.accentText : 'text-slate-500'}`}>
                    {item.hero}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-400/15 space-y-3">
          {/* Intro Experience Setting */}
          <div className="space-y-1">
            <label
              htmlFor="intro-exp-desktop"
              className="block text-[10px] font-semibold uppercase tracking-widest text-slate-400 px-0.5"
            >
              Intro Experience
            </label>
            <select
              id="intro-exp-desktop"
              value={introPref}
              onChange={(e) => setIntroPref(e.target.value as IntroPreference)}
              className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-[#0A111C] border border-[#232D3F] text-slate-200 focus:outline-none focus:border-emerald-400/60 cursor-pointer"
            >
              <option value="always">Play intro every time</option>
              <option value="once">Play intro only once</option>
              <option value="skip">Skip intro automatically</option>
            </select>
          </div>

          {/* Character Entry Animation & Sound Toggles */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setEntryAnimsEnabled((v) => !v)}
              aria-pressed={entryAnimsEnabled}
              className={`px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg border transition-colors cursor-pointer ${
                entryAnimsEnabled
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-[#232D3F] bg-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Anims {entryAnimsEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setEntrySoundEnabled((v) => !v)}
              aria-pressed={entrySoundEnabled}
              className={`px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg border transition-colors cursor-pointer ${
                entrySoundEnabled
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#232D3F] bg-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              SFX {entrySoundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          {/* Reset Progress Control */}
          {confirmReset ? (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/40 space-y-2">
              <p className="text-[11px] text-red-200 leading-snug">Clear all logged progress?</p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void handleResetConfirmed()}
                  className="flex-1 py-1 text-[11px] font-medium bg-red-600 hover:bg-red-700 text-white rounded cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 py-1 text-[11px] text-slate-300 hover:text-white border border-[#232D3F] rounded cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 hover:text-red-300 border border-[#232D3F] hover:border-red-500/40 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Progress
            </button>
          )}

          {store.user ? (
            <div className="space-y-2">
              <div className="px-1">
                <p className="text-xs font-medium text-slate-200 truncate">
                  {store.memberProfile?.displayName || store.user.displayName || 'Signed-in Student'}
                </p>
                <p className="text-[11px] text-emerald-400">Cloud sync active</p>
              </div>
              <button
                onClick={handleSignOutClick}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white border border-[#232D3F] hover:border-slate-500 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-400 px-1 leading-relaxed">
                Sign in with Google to save progress across devices.
              </p>
              <button
                onClick={store.handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in with Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-[#0D121A] border-r border-[#232D3F] flex flex-col h-full z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#232D3F]">
              <span className="font-display text-2xl font-bold tracking-wide text-white">
                Avengers<span className="text-red-500">JEE</span>
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                const itemTheme = HERO_THEMES[item.id];
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? `bg-[#161D28] text-white border ${itemTheme.accentBorder}`
                        : 'text-slate-400 hover:text-slate-100 hover:bg-[#161D28]/60 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? itemTheme.accentText : 'text-slate-500'}`} />
                    <div>
                      <p className="text-sm font-medium leading-tight">{item.label}</p>
                      <p className={`text-[11px] leading-tight mt-0.5 ${active ? itemTheme.accentText : 'text-slate-500'}`}>
                        {item.hero}
                      </p>
                    </div>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#232D3F] space-y-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="intro-exp-mobile"
                  className="block text-[10px] font-semibold uppercase tracking-widest text-slate-400 px-0.5"
                >
                  Intro Experience
                </label>
                <select
                  id="intro-exp-mobile"
                  value={introPref}
                  onChange={(e) => setIntroPref(e.target.value as IntroPreference)}
                  className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-[#0A111C] border border-[#232D3F] text-slate-200 focus:outline-none focus:border-emerald-400/60 cursor-pointer"
                >
                  <option value="always">Play intro every time</option>
                  <option value="once">Play intro only once</option>
                  <option value="skip">Skip intro automatically</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEntryAnimsEnabled((v) => !v)}
                  aria-pressed={entryAnimsEnabled}
                  className={`px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg border transition-colors cursor-pointer ${
                    entryAnimsEnabled
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                      : 'border-[#232D3F] bg-transparent text-slate-400'
                  }`}
                >
                  Anims {entryAnimsEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setEntrySoundEnabled((v) => !v)}
                  aria-pressed={entrySoundEnabled}
                  className={`px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-lg border transition-colors cursor-pointer ${
                    entrySoundEnabled
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : 'border-[#232D3F] bg-transparent text-slate-400'
                  }`}
                >
                  SFX {entrySoundEnabled ? 'On' : 'Off'}
                </button>
              </div>

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  void store.resetAllProgress();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs text-slate-400 border border-[#232D3F] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Progress
              </button>
              {store.user ? (
                <button
                  onClick={handleSignOutClick}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 border border-[#232D3F] rounded-lg cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              ) : (
                <button
                  onClick={store.handleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-red-600 text-white rounded-lg cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 relative z-10">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 bg-[#080D16]/82 backdrop-blur-xl border-b border-slate-400/20 shadow-[0_6px_24px_-16px_rgba(14,165,233,0.45)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-slate-200 truncate whitespace-nowrap">
              {activeNav.label}
              <span className="mx-2 text-sky-500/60" aria-hidden="true">·</span>
              <span className={activeTheme.accentText}>{activeTheme.heroName}</span>
            </span>
          </div>
          <div className="shrink-0 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSpideyEnabled((prev) => !prev)}
              aria-pressed={spideyEnabled}
              title={spideyEnabled ? 'Hide swinging Spider-Man' : 'Show swinging Spider-Man'}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                spideyEnabled
                  ? 'border-red-500/50 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                  : 'border-[#232D3F] bg-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Spidey {spideyEnabled ? 'On' : 'Off'}
            </button>
            {store.user ? (
              store.memberProfile?.onboardingCompleted ? (
                <MiniAvengersPermit
                  profile={store.memberProfile}
                  clearanceLevel={clearance.current.level}
                  onClick={() => setProfilePanelOpen(true)}
                />
              ) : store.profileLoaded ? (
                <button
                  type="button"
                  onClick={() => setShowOnboarding(true)}
                  className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider bg-sky-600/85 hover:bg-sky-500 text-white border border-amber-300/45 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Claim Permit
                </button>
              ) : (
                <span className="text-xs text-slate-400 hidden sm:inline">Loading…</span>
              )
            ) : (
              <button
                onClick={store.handleSignIn}
                className="px-3.5 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 max-w-6xl w-full mx-auto">
          {store.syncError && (
            <div className="mb-6 p-3.5 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-300">
              {store.syncError}
            </div>
          )}

          <div key={section} className="hud-page-enter">
            {section === 'overview' && (
              <OverviewView
                settings={store.settings}
                todos={store.todos}
                scheduleItems={store.scheduleItems}
                pyqProgress={store.pyqProgress}
                mockTests={store.mockTests}
                onUpdateSettings={store.updateSettings}
                onAddScheduleItem={store.addScheduleItem}
                onToggleScheduleItem={store.toggleScheduleItem}
                onDeleteScheduleItem={store.deleteScheduleItem}
                onAddTodo={store.addTodo}
                onToggleTodo={store.toggleTodo}
                onDeleteTodo={store.deleteTodo}
                onNavigate={navigateToModule}
              />
            )}

            {section === 'revision' && (
              <RevisionView
                revisions={store.revisions}
                onAddRevision={store.addRevision}
                onCompletePass={store.completeRevisionPass}
                onDeleteRevision={store.deleteRevision}
              />
            )}

            {section === 'study' && (
              <StudySectionView
                sessions={store.sessions}
                totalStudyMinutes={store.settings.totalStudyMinutes}
                onLogSession={store.logStudySession}
              />
            )}

            {section === 'pyq' && (
              <PyqTrackerView
                pyqProgress={store.pyqProgress}
                onUpdateChapter={store.updatePyqChapter}
              />
            )}

            {section === 'doubts' && (
              <DoubtNoterView
                doubts={store.doubts}
                onAddDoubt={store.addDoubt}
                onUpdateDoubt={store.updateDoubt}
                onDeleteDoubt={store.deleteDoubt}
                onAskJarvis={handleAskJarvis}
              />
            )}

            {section === 'jarvis' && (
              <JarvisView
                messages={jarvisMessages}
                onMessagesChange={setJarvisMessages}
                prefill={jarvisPrefill}
                onConsumePrefill={() => setJarvisPrefill(null)}
                onSaveToDoubts={(input) => {
                  store.addDoubt(input);
                }}
              />
            )}

            {section === 'mocks' && (
              <MockAnalyticsView
                mockTests={store.mockTests}
                onAddMockTest={store.addMockTest}
                onDeleteMockTest={store.deleteMockTest}
              />
            )}

            {section === 'loki' && (
              <LokiChroniclesView
                journalEntries={store.journalEntries}
                journalReady={store.journalReady}
                isSignedIn={Boolean(store.user)}
                onSaveEntry={store.saveJournalEntry}
                onDeleteEntry={store.deleteJournalEntry}
              />
            )}
          </div>
        </main>
      </div>

      {!showIntro && <SwingingSpiderMan section={section} enabled={spideyEnabled} />}
      <LofiPlayer />

      {activeEntry && !showIntro && (
        <CharacterEntryOverlay
          section={activeEntry.section}
          playKey={activeEntry.key}
          soundEnabled={entrySoundEnabled}
          onToggleSound={() => setEntrySoundEnabled((v) => !v)}
          onComplete={() => setActiveEntry(null)}
        />
      )}

      {showIntro && (
        <DoomProtocolLanding
          isSignedIn={Boolean(store.user)}
          userName={store.memberProfile?.displayName || store.user?.displayName}
          onSignIn={handleLandingSignIn}
          onInitializeComplete={completeIntro}
        />
      )}

      {showOnboarding && store.user && !showIntro && (
        <AvengersOnboardingModal
          defaultName={store.memberProfile?.displayName || store.user.displayName || ''}
          initialClearanceLevel={clearance.current.level}
          onComplete={store.completeOnboarding}
          onFinish={() => setShowOnboarding(false)}
        />
      )}

      {profilePanelOpen && store.user && store.memberProfile && (
        <AvengersProfilePanel
          profile={store.memberProfile}
          email={store.user.email}
          clearance={clearance}
          stats={memberStats}
          onClose={() => setProfilePanelOpen(false)}
          onUpdateProfile={store.updateMemberProfile}
          onSignOut={handleSignOutClick}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
