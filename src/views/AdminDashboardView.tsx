import {
  normalizeFooterSettings,
  resolveInheritedFooterCopyright,
  resolveInheritedFooterIntro
} from '../utils/appearanceUtils';
import {
  DEFAULT_WEBSITE_BRANDING,
  DEFAULT_WEBSITE_FOOTER_SETTINGS,
  WebsiteBrandingSettings,
  WebsiteFooterSettings,
  SaasNavPage,
  AdsSettings,
  DEFAULT_LESSON_PLAN_ADS_SETTINGS,
  VERIFIED_MONETAG_PRESETS
} from '../types/platform';
import React, {
  useState,
  useEffect,
  useCallback
} from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  BookOpen,
  Copy,
  Check,
  Palette,
  ArrowLeft,
  LogOut,
  BarChart3,
  ExternalLink,
  Eye,
  MessageCircle,
  Activity,
  TrendingUp,
  Globe,
  FileText,
  Megaphone,
  Bell,
  Key,
  RefreshCw,
  Newspaper,
  SlidersHorizontal,
  Columns,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  CalendarDays,
  CalendarRange,
  Users
} from 'lucide-react';
import {
  useAuth
} from '../context/AuthContext';
import {
  WebsiteDesignManager
} from '../components/WebsiteDesignManager';
import {
  ColorAppearanceManager
} from '../components/WebsiteDesignManager';
import {
  WebsitePagesManager
} from '../components/WebsitePagesManager';
import {
  AdsManager
} from '../components/AdsManager';
import {
  AdminNotificationManager
} from '../components/AdminNotificationManager';
import {
  AdminBlogManager
} from '../components/AdminBlogManager';
import {
  AdminWhatsAppSettings
} from '../components/AdminNotificationManager';
import {
  AdminLayoutBuilder
} from '../components/AdminLayoutBuilder';
import {
  VisualHeaderDesigner
} from '../components/VisualHeaderDesigner';
import {
  AdminCurriculumManager
} from '../components/AdminCurriculumManager';
import {
  AdminLessonPlanTemplateDesigner
} from '../components/AdminLessonPlanTemplateDesigner';
import {
  NurserySubjectsAndColorsManager
} from '../components/NurserySubjectsAndColorsManager';
import {
  GeneralActivitiesBankPanel
} from './CreateLessonPlanView';
import {
  ActivityBankEntry,
  ActivityBankSelection,
  LessonPlan,
  applyActivityBankEntryToLessonPlan,
  createEmptyLessonPlan,
  getFixedStageLabel,
  getSavedLessonPlans,
  normalizeLessonPlanStages,
  renumberActivityText,
  saveLessonPlanLocal
} from '../services/lessonPlanStorageService';
import type { LessonPlanLanguage } from '../services/lessonPlanTranslationService';
import {
  useWebsiteDesign
} from '../context/WebsiteDesignContext';
import {
  formatWhatsAppDisplayNumber
} from '../utils/authorAndViewUtils';
import {
  getAnalyticsSummary,
  subscribeToSharedAnalytics,
  AnalyticsSummary,
  GA_MEASUREMENT_ID
} from '../services/seoService';
import {
  LessonPlanAdminAnalytics,
  loadLessonPlanAdminAnalytics
} from '../services/lessonPlanAnalyticsService';
import {
  getAdsSettings,
  getCachedAdsSettingsSync,
  subscribeToAdsSettings
} from '../services/siteSettingsService';
import {
  AdRuntimeEntry,
  isLessonPlanAdSlotRenderable,
  normalizeLessonPlanInPagePushConfig,
  subscribeToAdRuntimeStatus
} from '../utils/articleAdInjector';

interface AdminDashboardViewProps {
  onNavigate: (page: SaasNavPage) => void;
  onLogout?: () => void;
}

type AdminTab =
  | 'pages'
  | 'blog'
  | 'curriculum'
  | 'activitiesBank'
  | 'templateDesigner'
  | 'nursery'
  | 'design'
  | 'appearance'
  | 'headerDesigner'
  | 'layoutBuilder'
  | 'footer'
  | 'whatsapp'
  | 'ads'
  | 'analytics'
  | 'notifications'
  | 'security';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onNavigate,
  onLogout
}) => {
  const { user, isAdmin, signOutUser } = useAuth();
  const { whatsappContact } = useWebsiteDesign();
  const [activeTab, setActiveTab] = useState<AdminTab>('blog');
  const [copiedScript, setCopiedScript] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsSummary>(() => getAnalyticsSummary());

  useEffect(() => {
    if (activeTab === 'analytics') {
      const unsubscribe = subscribeToSharedAnalytics((fresh) => {
        setAnalyticsData(fresh);
      });
      return () => unsubscribe();
    }
  }, [activeTab]);

  // If not logged in as Admin, block access securely
  if (!isAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="bg-white rounded-2xl p-8 border border-red-200 shadow-xl space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Access Restricted: Administrator Privileges Required
          </h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            The Admin Management Dashboard is exclusively reserved for the verified portal administrator.
          </p>
          <div className="pt-4 flex justify-center">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-600 text-white transition-all shadow-sm cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Public Newsroom</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const adminSetupScript = `// scripts/setup-admin.js
// Run locally with Firebase Admin SDK credentials:
const admin = require('firebase-admin');

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: 'isezerano-news'
});

const db = admin.firestore();

async function promoteToAdmin(targetEmail) {
  const usersRef = db.collection('users');
  const snapshot = await usersRef.where('email', '==', targetEmail).get();

  if (snapshot.empty) {
    console.log('No user found with email:', targetEmail);
    return;
  }

  for (const docSnap of snapshot.docs) {
    await docSnap.ref.update({
      role: 'admin',
      status: 'active',
      updatedAt: new Date().toISOString()
    });
    console.log(\`Successfully promoted \${targetEmail} to Admin!\`);
  }
}

promoteToAdmin('twizerefelix90@gmail.com');`;

  const handleLogoutClick = async () => {
    if (onLogout) {
      onLogout();
    } else {
      await signOutUser();
      onNavigate('home');
    }
  };

  const trackedSections = [
    { key: 'home', label: 'Newspaper Front Page', path: '/' },
    { key: 'blog', label: 'News Articles & Categories', path: '/blog' },
    { key: 'about', label: 'About Us', path: '/about' },
    { key: 'contact', label: 'Contact Us', path: '/contact' },
    { key: 'privacy', label: 'Privacy Policy', path: '/privacy' },
    { key: 'terms', label: 'Terms & Conditions', path: '/terms' },
    { key: 'admin', label: 'Admin Management Portal', path: '/admin' }
  ];

  const activeSectionsCount = trackedSections.filter(
    (item) => (analyticsData.pageViewsByPage[item.key] || 0) > 0
  ).length;

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg border border-teal-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-semibold mb-2 border border-teal-500/30">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
            <span>Authorized Administrator{user?.displayName ? `: ${user.displayName}` : ''}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            ISEZERANO ONLINE – Newsroom Admin Dashboard
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Publish news articles, moderate reader comments, customize design &amp; static pages, and monitor live traffic.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
          >
            <Newspaper className="w-4 h-4" />
            <span>View Public Site</span>
          </button>
          <button
            type="button"
            onClick={handleLogoutClick}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md transition-all active:scale-95 cursor-pointer"
            title="Terminate administrator session and return to public website"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-xl p-1.5 border border-slate-200 shadow-sm flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('blog')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'blog'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4 text-teal-400" />
          <span>News &amp; Editorial</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'blog' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Articles, Authors, Categories &amp; Comments
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('curriculum')}
          data-testid="admin-tab-curriculum"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'curriculum'
              ? 'bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4 text-emerald-300" />
          <span>Curriculum</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'curriculum' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            Levels, Units &amp; Lessons
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activitiesBank')}
          data-testid="admin-tab-activities-bank"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'activitiesBank'
              ? 'bg-indigo-700 text-white shadow-sm ring-2 ring-indigo-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4 text-indigo-300" />
          <span>Activities Bank</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'activitiesBank' ? 'bg-indigo-800 text-indigo-100' : 'bg-indigo-100 text-indigo-800'
            }`}
          >
            Admin Only
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('templateDesigner')}
          data-testid="admin-tab-template-designer"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'templateDesigner'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Columns className="w-4 h-4 text-teal-300" />
          <span>Lesson Plan Template Designer</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'templateDesigner' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Tables, Borders &amp; Labels
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('nursery')}
          data-testid="admin-tab-nursery"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'nursery'
              ? 'bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4 text-emerald-300" />
          <span>Nursery Reports</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'nursery' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            Subjects, Colors &amp; Cards
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pages')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'pages'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4 text-amber-300" />
          <span>Website Pages</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'pages' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            About, Contact, Privacy, Terms
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('design')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'design'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Palette className="w-4 h-4 text-amber-300" />
          <span>Website Branding &amp; Logo</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'design' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Name, Desc &amp; Logo
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('appearance')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'appearance'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 text-teal-400" />
          <span>Color &amp; Appearance</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'appearance' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Theme &amp; Colors
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('headerDesigner')}
          data-testid="admin-tab-header-designer"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'headerDesigner'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 text-amber-300" />
          <span>Visual Header Designer</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'headerDesigner' ? 'bg-teal-800 text-teal-100' : 'bg-amber-100 text-amber-800'
            }`}
          >
            Drag &amp; Resize
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('layoutBuilder')}
          data-testid="admin-tab-layout-builder"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'layoutBuilder'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Columns className="w-4 h-4 text-teal-400" />
          <span>Layout &amp; Columns</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'layoutBuilder' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Widths &amp; (+) Builder
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('footer')}
          data-testid="admin-tab-footer"
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'footer'
              ? 'bg-teal-700 text-white shadow-sm ring-2 ring-teal-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4 text-teal-400" />
          <span>Footer Settings</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'footer' ? 'bg-teal-800 text-teal-100' : 'bg-teal-100 text-teal-800'
            }`}
          >
            Footer Copy
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('whatsapp')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'whatsapp'
              ? 'bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <MessageCircle className="w-4 h-4 text-emerald-400" />
          <span>WhatsApp Contact Settings</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'whatsapp' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {whatsappContact.enabled ? 'Active' : 'Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ads')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'ads'
              ? 'bg-indigo-700 text-white shadow-sm ring-2 ring-indigo-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Megaphone className="w-4 h-4 text-amber-300" />
          <span>Ads Management</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'ads' ? 'bg-indigo-800 text-indigo-100' : 'bg-indigo-100 text-indigo-800'
            }`}
          >
            Vignette, In-Page Push &amp; In-Article
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('analytics');
            setAnalyticsData(getAnalyticsSummary());
          }}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-300" />
          <span>Website Analytics</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'analytics' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            GA4 Live
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'notifications'
              ? 'bg-emerald-700 text-white shadow-sm ring-2 ring-emerald-400/30'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Bell className="w-4 h-4 text-emerald-400" />
          <span>Push Notifications</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
              activeTab === 'notifications' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            FCM
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'security'
              ? 'bg-slate-800 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Key className="w-4 h-4" />
          <span>Admin Setup &amp; Security</span>
        </button>
      </div>

      {/* ================= TAB: NEWS ARTICLES, CATEGORIES & COMMENTS ================= */}
      {activeTab === 'blog' && <AdminBlogManager />}

      {/* ================= TAB: ADMIN CURRICULUM MANAGEMENT ================= */}
      {activeTab === 'curriculum' && <AdminCurriculumManager />}

      {/* ================= TAB: ADMIN GENERAL ACTIVITIES BANK & AUTO-NUMBER ================= */}
      {activeTab === 'activitiesBank' && <AdminActivitiesBankTab />}

      {/* ================= TAB: LESSON PLAN TEMPLATE DESIGNER ================= */}
      {activeTab === 'templateDesigner' && <AdminLessonPlanTemplateDesigner />}

      {/* ================= TAB: NURSERY REPORT CARD & SUBJECTS/COLORS MANAGER ================= */}
      {activeTab === 'nursery' && (
        <div className="space-y-4" data-testid="admin-nursery-panel">
          <div className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Nursery Report Card Workspace
              </h3>
              <p className="text-xs text-slate-600">
                Manage nursery students, Terms 1–3 assessments, school information, preview, printing, and PDF export.
              </p>
            </div>
            <button
              type="button"
              data-testid="admin-open-nursery-workspace-btn"
              onClick={() => onNavigate('nursery')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Nursery Report Card (/nursery)</span>
            </button>
          </div>
          <NurserySubjectsAndColorsManager />
        </div>
      )}

      {/* ================= TAB: WEBSITE PAGES MANAGEMENT (About, Contact, Privacy, Terms) ================= */}
      {activeTab === 'pages' && <WebsitePagesManager />}

      {/* ================= TAB: WEBSITE DESIGN, TYPOGRAPHY & LOGO MANAGER ================= */}
      {activeTab === 'design' && <WebsiteDesignManager />}

      {/* ================= TAB: COLOR & APPEARANCE CUSTOMIZATION ================= */}
      {activeTab === 'appearance' && <ColorAppearanceManager />}

      {/* ================= TAB: VISUAL DRAG-AND-DROP HEADER DESIGNER ================= */}
      {activeTab === 'headerDesigner' && <VisualHeaderDesigner />}

      {/* ================= TAB: LAYOUT WIDTHS & DYNAMIC PAGE COLUMNS ================= */}
      {activeTab === 'layoutBuilder' && <AdminLayoutBuilder />}

      {/* ================= TAB: FOOTER SETTINGS ================= */}
      {activeTab === 'footer' && <AdminFooterSettings />}

      {/* ================= TAB: WHATSAPP CONTACT SETTINGS ================= */}
      {activeTab === 'whatsapp' && <AdminWhatsAppSettings />}

      {/* ================= TAB: ADS MANAGEMENT ================= */}
      {activeTab === 'ads' && <AdsManager />}

      {/* ================= TAB: WEBSITE ANALYTICS & GOOGLE ANALYTICS 4 ================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Top Status & Overview Banner */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 rounded-2xl p-6 text-white border border-emerald-500/30 shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold mb-2 border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Google Analytics 4 • Live Stream Connected</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Website Traffic &amp; Reader Analytics
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                  Monitoring readership activity, section page views, and WhatsApp inquiries for{' '}
                  <span className="text-emerald-300 font-semibold">ISEZERANO ONLINE</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnalyticsData(getAnalyticsSummary())}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all cursor-pointer"
                  title="Refresh live metrics from Cloud Firestore and local session"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Metrics</span>
                </button>

                <a
                  href="https://analytics.google.com/analytics/web/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all cursor-pointer"
                  title="Open official Google Analytics property console"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open GA4 Console</span>
                </a>
              </div>
            </div>

            {/* Connection Credentials Pill Bar */}
            <div className="mt-5 pt-4 border-t border-slate-700/60 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="flex items-center space-x-2 bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-400 font-medium">Measurement ID:</span>
                <code className="text-emerald-400 font-mono font-bold bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/60">
                  {analyticsData.measurementId || GA_MEASUREMENT_ID}
                </code>
              </div>
              <div className="flex items-center space-x-2 bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-400 font-medium">Firebase Project:</span>
                <span className="text-teal-300 font-mono font-semibold">isezerano-news</span>
              </div>
              <div className="flex items-center space-x-2 bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-400 font-medium">WhatsApp Conversion:</span>
                <span className="text-amber-300 font-mono font-semibold">
                  {formatWhatsAppDisplayNumber(whatsappContact.phoneNumber)}
                </span>
              </div>
            </div>
          </div>

          {/* Key Metrics Grid (3 Cards) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* 1. Page Views */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total Page Views
                </span>
                <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-teal-600">
                  <Eye className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-slate-900 tracking-tight">
                {analyticsData.totalPageViews}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                <span className="text-emerald-600 font-semibold">SPA tracked</span> across all public routes
              </p>
            </div>

            {/* 2. WhatsApp Inquiries */}
            <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs hover:border-emerald-300 transition-all bg-linear-to-b from-white to-emerald-50/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  WhatsApp Inquiries
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600">
                  <MessageCircle className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-emerald-700 tracking-tight">
                {analyticsData.totalWhatsAppClicks}
              </div>
              <p className="text-xs text-emerald-800/80 mt-1">
                Clicks on {formatWhatsAppDisplayNumber(whatsappContact.phoneNumber)} button
              </p>
            </div>

            {/* 3. Active Sections */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Active Portal Sections
                </span>
                <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
                  <Globe className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-sky-700 tracking-tight">
                {activeSectionsCount} / {trackedSections.length}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Sections visited in shared telemetry
              </p>
            </div>
          </div>

          {/* Detailed Two-Column Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column A: Traffic Breakdown by Page */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center space-x-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>Traffic by Website Section</span>
                </h3>
                <span className="text-xs text-slate-500">
                  {analyticsData.totalPageViews} total views
                </span>
              </div>

              <div className="space-y-3 pt-2">
                {trackedSections.map((item) => {
                  const count = analyticsData.pageViewsByPage[item.key] || 0;
                  const percentage =
                    analyticsData.totalPageViews > 0
                      ? Math.round((count / analyticsData.totalPageViews) * 100)
                      : 0;

                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center space-x-1.5 font-medium text-slate-700">
                          <span className="font-semibold text-slate-900">{item.label}</span>
                          <span className="text-slate-400 font-mono text-[11px]">({item.path})</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900">{count} views</span>
                          <span className="text-slate-400 text-[11px] w-8 text-right">{percentage}%</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-600 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Column B: Real-Time Event Activity Feed */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center space-x-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <span>Recent Activity Stream</span>
                </h3>
                <span className="text-xs text-slate-500">Live feed</span>
              </div>

              {analyticsData.recentEvents.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No activity events recorded yet. Browse the newsroom pages to test tracking.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {analyticsData.recentEvents.map((evt) => {
                    const isWhatsApp = evt.eventName === 'whatsapp_click';
                    const badgeColor = isWhatsApp
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-slate-100 text-slate-700 border-slate-200';

                    return (
                      <div
                        key={evt.id}
                        className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-white hover:border-slate-200 transition-colors flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}>
                              {evt.eventName}
                            </span>
                            <span className="text-slate-400 text-[11px] font-mono">
                              /{evt.page}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 text-xs">
                            {evt.label}
                          </p>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 font-mono">
                          {new Date(evt.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Architectural Transparency & Security Disclosure */}
          <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 text-xs text-slate-600 space-y-4">
            <div className="font-bold text-slate-900 flex items-center space-x-2 text-sm">
              <Globe className="w-4 h-4 text-teal-600" />
              <span>Google Analytics 4 &amp; Shared Cloud Firestore Telemetry</span>
            </div>
            <p className="leading-relaxed">
              Traffic and reader interactions are tracked with dual-layer integrity for{' '}
              <span className="font-semibold text-slate-900">ISEZERANO ONLINE</span>:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-800 block text-xs">Google Analytics 4 Property</span>
                <p className="text-[11px] text-slate-600 leading-normal">
                  Official stream (
                  <code className="text-emerald-700 font-mono font-semibold">
                    {analyticsData.measurementId || GA_MEASUREMENT_ID}
                  </code>
                  ) transmits telemetry to Google Cloud for reports and audience demographics.
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-800 block text-xs">Shared Cloud Counters</span>
                <p className="text-[11px] text-slate-600 leading-normal">
                  Page views and WhatsApp clicks synchronize to Firestore (
                  <code className="text-teal-700 font-mono font-semibold">site_stats/counters</code>) across devices.
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-800 block text-xs">Data Preservation</span>
                <p className="text-[11px] text-slate-600 leading-normal">
                  Existing view counts and historical metrics are preserved continuously in Cloud Firestore.
                </p>
              </div>
            </div>
          </div>

          {/* Dedicated Independent Lesson Preparation Analytics */}
          <LessonPlanAnalyticsSection />
        </div>
      )}

      {/* ================= TAB: PUSH NOTIFICATIONS (FCM) ================= */}
      {activeTab === 'notifications' && <AdminNotificationManager />}

      {/* ================= TAB: ADMIN SETUP & SECURITY ================= */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center space-x-2">
              <Key className="w-4 h-4 text-teal-700" />
              <span>Admin-Only Authentication &amp; Security Rules</span>
            </h3>

            <p className="text-xs text-slate-600 leading-relaxed">
              ISEZERANO ONLINE operates as a dedicated news portal with <strong>Admin-Only authentication</strong>. Public visitors can browse, search, read, comment, and subscribe to breaking news alerts without creating an account. Administrative access is strictly limited to verified Google login for{' '}
              <code className="font-mono text-teal-800 font-semibold">twizerefelix90@gmail.com</code> and enforced server-side in Cloud Firestore and Firebase Storage security rules.
            </p>

            {/* Script Box */}
            <div className="relative">
              <div className="flex items-center justify-between px-4 py-2 bg-slate-900 text-slate-300 rounded-t-xl text-xs font-mono">
                <span>scripts/setup-admin.js</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(adminSetupScript);
                    setCopiedScript(true);
                    setTimeout(() => setCopiedScript(false), 2500);
                  }}
                  className="inline-flex items-center space-x-1 text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'Copied' : 'Copy Script'}</span>
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-emerald-300 text-[11px] font-mono rounded-b-xl overflow-x-auto border-x border-b border-slate-800 leading-relaxed">
                {adminSetupScript}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== ADMIN FOOTER SETTINGS ====================
interface FooterFormState {
  introDescription: string;
  portalNotice: string;
  additionalNotice: string;
  adminLinkLabel: string;
  sectionsHeading: string;
  legalHeading: string;
  contactLinkLabel: string;
  privacyLinkLabel: string;
  termsLinkLabel: string;
  copyrightText: string;
}

const buildFormStateFromSettings = (
  footerSettings: WebsiteFooterSettings,
  branding: WebsiteBrandingSettings
): FooterFormState => {
  const normalized = normalizeFooterSettings(footerSettings);
  return {
    introDescription:
      normalized.introDescription || resolveInheritedFooterIntro(branding),
    portalNotice: normalized.portalNotice,
    additionalNotice: normalized.additionalNotice,
    adminLinkLabel: normalized.adminLinkLabel,
    sectionsHeading: normalized.sectionsHeading,
    legalHeading: normalized.legalHeading,
    contactLinkLabel: normalized.contactLinkLabel,
    privacyLinkLabel: normalized.privacyLinkLabel,
    termsLinkLabel: normalized.termsLinkLabel,
    copyrightText:
      normalized.copyrightText || resolveInheritedFooterCopyright(branding)
  };
};

export const AdminFooterSettings: React.FC = () => {
  const { isAdmin } = useAuth();
  const {
    footerSettings,
    branding,
    saveFooterSettings,
    isPublishing
  } = useWebsiteDesign();

  const [formState, setFormState] = useState<FooterFormState>(() =>
    buildFormStateFromSettings(footerSettings, branding)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isDirty) {
      setFormState(buildFormStateFromSettings(footerSettings, branding));
    }
  }, [footerSettings, branding, isDirty]);

  if (!isAdmin) {
    return (
      <div
        data-testid="footer-settings-access-denied"
        className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3"
      >
        <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          Administrator Access Required
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Only the authorized administrator can inspect or modify Footer Settings.
        </p>
      </div>
    );
  }

  const updateField = <K extends keyof FooterFormState>(
    key: K,
    value: FooterFormState[K]
  ) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setFeedback(null);
  };

  const buildPayloadForSave = (state: FooterFormState): WebsiteFooterSettings => {
    const inheritedIntro = resolveInheritedFooterIntro(branding).trim();
    const typedIntro = state.introDescription.trim();
    const effectiveIntro =
      !typedIntro || typedIntro === inheritedIntro ? '' : typedIntro;

    const typedCopyright = state.copyrightText.trim();
    const defaultCopyright = DEFAULT_WEBSITE_BRANDING.footerCopyright.trim();
    const effectiveCopyright =
      !typedCopyright || typedCopyright === defaultCopyright ? '' : typedCopyright;

    return normalizeFooterSettings({
      introDescription: effectiveIntro,
      portalNotice:
        state.portalNotice.trim() || DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice,
      additionalNotice: state.additionalNotice.trim(),
      adminLinkLabel:
        state.adminLinkLabel.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel,
      sectionsHeading:
        state.sectionsHeading.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading,
      legalHeading:
        state.legalHeading.trim() ||
        DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading,
      contactLinkLabel: state.contactLinkLabel.trim(),
      privacyLinkLabel: state.privacyLinkLabel.trim(),
      termsLinkLabel: state.termsLinkLabel.trim(),
      copyrightText: effectiveCopyright
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const payload = buildPayloadForSave(formState);
    const result = await saveFooterSettings(
      payload,
      'Updated Footer Settings from Admin Dashboard'
    );

    if (result.success) {
      setFormState(
        buildFormStateFromSettings(payload, {
          ...branding,
          footerCopyright:
            payload.copyrightText || DEFAULT_WEBSITE_BRANDING.footerCopyright
        })
      );
      setIsDirty(false);
      setFeedback({
        type: 'success',
        message: 'Footer settings saved and published to the public website.'
      });
    } else {
      setFeedback({
        type: 'error',
        message: result.error || 'Failed to save footer settings.'
      });
    }
  };

  const handleRestoreDefaults = async () => {
    setFeedback(null);
    setIsRestoring(true);
    try {
      const defaults: WebsiteFooterSettings = {
        ...DEFAULT_WEBSITE_FOOTER_SETTINGS
      };
      const result = await saveFooterSettings(
        defaults,
        'Restored default website footer text'
      );

      if (result.success) {
        setFormState(
          buildFormStateFromSettings(defaults, {
            ...branding,
            footerCopyright: DEFAULT_WEBSITE_BRANDING.footerCopyright
          })
        );
        setIsDirty(false);
        setFeedback({
          type: 'success',
          message:
            'Default footer text has been restored and published to the public website.'
        });
      } else {
        setFeedback({
          type: 'error',
          message: result.error || 'Failed to restore default footer text.'
        });
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDiscard = () => {
    setFormState(buildFormStateFromSettings(footerSettings, branding));
    setIsDirty(false);
    setFeedback(null);
  };

  const isBusy = isPublishing || isRestoring;

  return (
    <div className="space-y-6" data-testid="admin-footer-settings">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Footer Settings
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              Edit the introductory description, portal notices, column headings, link labels, and copyright text shown in the website footer. Saving updates the live public site immediately and persists in Cloud Firestore.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRestoreDefaults}
          disabled={isBusy}
          data-testid="footer-restore-defaults-btn"
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-50 self-start lg:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
          <span>
            {isRestoring ? 'Restoring Defaults...' : 'Restore Default Footer Text'}
          </span>
        </button>
      </div>

      {/* Feedback Message */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          data-testid="footer-settings-feedback"
          className={`p-4 rounded-xl border flex items-center space-x-2.5 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Editable Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6"
      >
        {/* Primary Footer Content */}
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Footer Description &amp; Notices
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Customize the introductory text and notices displayed in the main footer column.
            </p>
          </div>

          <div>
            <label
              htmlFor="footer-intro-description"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Website Description / Introductory Text
            </label>
            <textarea
              id="footer-intro-description"
              rows={3}
              maxLength={600}
              value={formState.introDescription}
              onChange={(e) => updateField('introDescription', e.target.value)}
              placeholder={resolveInheritedFooterIntro(branding)}
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Leave blank to inherit the default website description automatically without affecting page SEO metadata.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="footer-portal-notice"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Portal Tagline / Notice
              </label>
              <input
                id="footer-portal-notice"
                type="text"
                maxLength={160}
                value={formState.portalNotice}
                onChange={(e) => updateField('portalNotice', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.portalNotice}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-copyright-text"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Copyright Text
              </label>
              <input
                id="footer-copyright-text"
                type="text"
                maxLength={200}
                value={formState.copyrightText}
                onChange={(e) => updateField('copyrightText', e.target.value)}
                placeholder={DEFAULT_WEBSITE_BRANDING.footerCopyright}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="footer-additional-notice"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              Additional Footer Message or Notice (Optional)
            </label>
            <textarea
              id="footer-additional-notice"
              rows={2}
              maxLength={600}
              value={formState.additionalNotice}
              onChange={(e) => updateField('additionalNotice', e.target.value)}
              placeholder="Optional editorial notice, publishing schedule, or announcement shown under the portal notice (leave blank to hide)"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500 leading-relaxed"
            />
          </div>
        </div>

        {/* Headings & Link Labels */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Footer Headings &amp; Link Labels
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Customize section headings and link labels displayed in the footer columns and bottom bar.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="footer-sections-heading"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                News &amp; Sections Heading
              </label>
              <input
                id="footer-sections-heading"
                type="text"
                maxLength={80}
                value={formState.sectionsHeading}
                onChange={(e) => updateField('sectionsHeading', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.sectionsHeading}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-legal-heading"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Contact &amp; Legal Heading
              </label>
              <input
                id="footer-legal-heading"
                type="text"
                maxLength={80}
                value={formState.legalHeading}
                onChange={(e) => updateField('legalHeading', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.legalHeading}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-admin-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Admin Portal Link Label
              </label>
              <input
                id="footer-admin-link-label"
                type="text"
                maxLength={60}
                value={formState.adminLinkLabel}
                onChange={(e) => updateField('adminLinkLabel', e.target.value)}
                placeholder={DEFAULT_WEBSITE_FOOTER_SETTINGS.adminLinkLabel}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-contact-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Contact Link Label (Optional)
              </label>
              <input
                id="footer-contact-link-label"
                type="text"
                maxLength={60}
                value={formState.contactLinkLabel}
                onChange={(e) => updateField('contactLinkLabel', e.target.value)}
                placeholder="Contact Us (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-privacy-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Privacy Policy Link Label (Optional)
              </label>
              <input
                id="footer-privacy-link-label"
                type="text"
                maxLength={60}
                value={formState.privacyLinkLabel}
                onChange={(e) => updateField('privacyLinkLabel', e.target.value)}
                placeholder="Privacy Policy (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label
                htmlFor="footer-terms-link-label"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Terms &amp; Conditions Label (Optional)
              </label>
              <input
                id="footer-terms-link-label"
                type="text"
                maxLength={60}
                value={formState.termsLinkLabel}
                onChange={(e) => updateField('termsLinkLabel', e.target.value)}
                placeholder="Terms & Conditions (Default)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500">
            {isDirty ? (
              <span className="text-amber-700 font-semibold">
                You have unsaved footer text changes.
              </span>
            ) : (
              <span>All saved footer text is synced with the live public website.</span>
            )}
          </div>

          <div className="flex items-center space-x-2.5">
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscard}
                disabled={isBusy}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Discard Changes
              </button>
            )}

            <button
              type="submit"
              disabled={isBusy}
              data-testid="footer-save-changes-btn"
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// --- Merged from src/components/LessonPlanAnalyticsSection.tsx ---

export const LessonPlanAnalyticsSection: React.FC = () => {
  const [data, setData] = useState<LessonPlanAdminAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [adsSettings, setAdsSettings] = useState<AdsSettings>(() => getCachedAdsSettingsSync());
  const [ippRuntime, setIppRuntime] = useState<AdRuntimeEntry | undefined>(undefined);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const next = await loadLessonPlanAdminAnalytics();
      setData(next);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    let active = true;
    getAdsSettings()
      .then((fresh) => {
        if (active) setAdsSettings(fresh);
      })
      .catch(() => {});
    const unsub = subscribeToAdsSettings((fresh) => {
      if (active) setAdsSettings(fresh);
    });
    const unsubRuntime = subscribeToAdRuntimeStatus((snapshot) => {
      if (active) setIppRuntime(snapshot.lessonPlanInPagePush);
    });
    return () => {
      active = false;
      unsub();
      unsubRuntime();
    };
  }, [refresh]);

  const topSlot = adsSettings.lessonPlanAds?.top ?? DEFAULT_LESSON_PLAN_ADS_SETTINGS.top;
  const bottomSlot = adsSettings.lessonPlanAds?.bottom ?? DEFAULT_LESSON_PLAN_ADS_SETTINGS.bottom;
  const lessonPlanIpp = normalizeLessonPlanInPagePushConfig(adsSettings.lessonPlanAds?.inPagePush);
  const topActive = Boolean(adsSettings.masterEnabled && isLessonPlanAdSlotRenderable(topSlot));
  const bottomActive = Boolean(adsSettings.masterEnabled && isLessonPlanAdSlotRenderable(bottomSlot));
  const lpIppActive = Boolean(adsSettings.masterEnabled && lessonPlanIpp.enabled);

  const lpIppScriptNote = (() => {
    if (!adsSettings.masterEnabled) return 'Paused (Master Ads Switch OFF)';
    if (!lessonPlanIpp.enabled) return 'Disabled';
    switch (ippRuntime?.scriptStatus) {
      case 'loaded':
        return 'Script loaded (verify impressions in Monetag)';
      case 'loading':
        return 'Loading script...';
      case 'error':
        return 'Script failed / blocked';
      case 'suppressed_preview':
        return 'Paused on preview host (live domain active)';
      case 'suppressed_admin':
        return 'Paused in /admin';
      case 'suppressed_device':
        return 'Hidden on current viewport';
      default:
        return 'Ready on /create & /saved (Global off)';
    }
  })();

  const maxDailyViews = Math.max(
    1,
    ...(data?.dailyRows.slice(0, 14).map((r) => r.views) || [1])
  );

  return (
    <section
      data-testid="lesson-plan-analytics-section"
      className="space-y-6 pt-4 border-t-2 border-dashed border-slate-200"
    >
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 rounded-2xl p-6 text-white shadow-sm border border-emerald-800/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Independent Lesson Preparation Analytics</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
              Lesson Preparation Traffic &amp; Ad Status
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Tracked separately from ordinary news article views using 30-minute session deduplication, bot filtering, and admin preview exclusion. No personal data is collected.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                data?.dataSource === 'firestore'
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
              }`}
            >
              {data?.dataSource === 'firestore' ? 'Cloud Firestore' : 'Local Cache'}
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {data?.error && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{data.error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Lesson Prep Views</span>
            <Eye className="w-4 h-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {(data?.summary.totalViews || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">Separate from newsroom views</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Est. Unique Visitors</span>
            <Users className="w-4 h-4 text-teal-600" aria-hidden="true" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {(data?.summary.uniqueVisitors || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">Anonymous browser-based (zero PII)</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">Today&apos;s Views</span>
            <CalendarDays className="w-4 h-4 text-sky-600" aria-hidden="true" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {(data?.todayViews || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">
            {data?.todayDateKey || '—'} · {(data?.todayUniqueVisitors || 0).toLocaleString()} est. unique
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-bold uppercase tracking-wider">This Month&apos;s Views</span>
            <CalendarRange className="w-4 h-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {(data?.thisMonthViews || 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">{data?.currentMonthKey || '—'}</p>
        </div>
      </div>

      {/* Daily Views & Monthly Rollups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">Daily Views Breakdown</h4>
            <span className="text-[11px] font-mono text-slate-500">Africa/Kigali</span>
          </div>
          {!data || data.dailyRows.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No Lesson Preparation visits recorded yet.
            </div>
          ) : (
            <div className="p-4 space-y-2.5 max-h-80 overflow-y-auto">
              {data.dailyRows.slice(0, 30).map((row) => {
                const pct = Math.max(4, Math.round((row.views / maxDailyViews) * 100));
                return (
                  <div key={row.dateKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-800">{row.dateKey}</span>
                      <span className="text-slate-600 tabular-nums">
                        <strong className="text-slate-900">{row.views.toLocaleString()}</strong> views ·{' '}
                        {row.uniqueVisitors.toLocaleString()} est. unique
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Monthly Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">Monthly Views Rollup</h4>
            <span className="text-[11px] text-slate-500">Daily uniques summed</span>
          </div>
          {!data || data.monthlyRollups.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No monthly totals yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="text-left px-4 py-2.5">Month</th>
                    <th className="text-right px-4 py-2.5">Views</th>
                    <th className="text-right px-4 py-2.5">Daily Uniques</th>
                    <th className="text-right px-4 py-2.5">Active Days</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.monthlyRollups.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{m.label}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-700">
                        {m.views.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                        {m.uniqueVisitors.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                        {m.activeDays}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Ad Placement Status & Honest Monetag Reporting Notice */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
          <h4 className="text-sm font-bold text-slate-900">
            Lesson Preparation Ad Placement Status
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-0.5">
            <span className="font-bold text-slate-800 block">Top Banner Slot</span>
            <span className={topActive ? 'text-emerald-700 font-bold' : 'text-slate-500 font-semibold'}>
              {topActive ? 'Active' : topSlot.enabled ? 'Enabled · Needs zone/creative' : 'Disabled'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-0.5">
            <span className="font-bold text-slate-800 block">Bottom Banner Slot</span>
            <span className={bottomActive ? 'text-emerald-700 font-bold' : 'text-slate-500 font-semibold'}>
              {bottomActive ? 'Active' : bottomSlot.enabled ? 'Enabled · Needs zone/creative' : 'Disabled'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-0.5">
            <span className="font-bold text-slate-800 block">OnClick / Popunder</span>
            <span className="text-emerald-700 font-bold">Blocked on Lesson Prep</span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-0.5">
            <span className="font-bold text-slate-800 block">
              Lesson Prep In-Page Push ({lessonPlanIpp.zoneId || VERIFIED_MONETAG_PRESETS.inPagePush.zoneId})
            </span>
            <span className={lpIppActive ? 'text-emerald-700 font-bold block' : 'text-slate-600 font-semibold block'}>
              {lpIppActive ? 'Active (Lesson Prep Only)' : !adsSettings.masterEnabled ? 'Paused (Master Off)' : 'Disabled'}
            </span>
            <span className="text-[11px] text-slate-500 block">{lpIppScriptNote}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-bold">Monetag Impressions &amp; Earnings Note</p>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              These numbers are <strong>Lesson Preparation page views</strong> — they are <strong>NOT Monetag ad impressions or revenue</strong>. No authorized Monetag reporting API is connected to this app. Check actual impressions, CPM, and earnings directly in your Monetag publisher dashboard.
            </p>
          </div>
          <a
            href="https://publishers.monetag.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-900 hover:bg-amber-800 text-white text-xs font-bold shrink-0 self-start sm:self-center"
          >
            <span>Open Monetag Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
};

// ==================== ADMIN-ONLY GENERAL ACTIVITIES BANK TAB ====================

export const AdminActivitiesBankTab: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [savedPlans, setSavedPlans] = useState<LessonPlan[]>(() =>
    isAdmin ? getSavedLessonPlans(user?.uid) : []
  );
  const [workingPlan, setWorkingPlan] = useState<LessonPlan>(() => {
    if (!isAdmin) return createEmptyLessonPlan();
    const list = getSavedLessonPlans(user?.uid);
    return normalizeLessonPlanStages(list[0] || createEmptyLessonPlan());
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setSavedPlans([]);
      setWorkingPlan(createEmptyLessonPlan());
      setStatusMessage(null);
      return;
    }
    const list = getSavedLessonPlans(user?.uid);
    setSavedPlans(list);
    setWorkingPlan((prev) => {
      if (prev.id && list.some((p) => p.id === prev.id)) return prev;
      return normalizeLessonPlanStages(list[0] || createEmptyLessonPlan());
    });
  }, [isAdmin, user?.uid]);

  if (!isAdmin) {
    return null;
  }

  const activeLanguage: LessonPlanLanguage =
    workingPlan.language === 'rw' ||
    workingPlan.language === 'fr' ||
    workingPlan.language === 'sw'
      ? workingPlan.language
      : 'en';

  const stageLabels = {
    introduction: getFixedStageLabel('introduction', activeLanguage),
    development: getFixedStageLabel('development', activeLanguage),
    conclusion: getFixedStageLabel('conclusion', activeLanguage)
  };

  const handleSelectPlan = (planId: string) => {
    if (!isAdmin) return;
    if (!planId) {
      setWorkingPlan(normalizeLessonPlanStages(createEmptyLessonPlan()));
      setStatusMessage('Switched to a blank draft plan.');
      return;
    }
    const found = savedPlans.find((p) => p.id === planId);
    if (found) {
      setWorkingPlan(normalizeLessonPlanStages(found));
      setStatusMessage(`Loaded "${found.lessonTitle || found.subject || 'Untitled Lesson Plan'}".`);
    }
  };

  const handleApplyActivityBank = (
    entry: ActivityBankEntry,
    selection: ActivityBankSelection,
    mode: 'replace' | 'append'
  ) => {
    if (!isAdmin) return;
    setWorkingPlan((prev) =>
      applyActivityBankEntryToLessonPlan(prev, entry, selection, mode, activeLanguage)
    );
    setStatusMessage(
      `Applied "${entry.title}" (${mode === 'append' ? 'appended & renumbered' : 'replaced'}). Click "Save Working Plan" to keep changes.`
    );
  };

  const handleAutoNumberAllStages = () => {
    if (!isAdmin) return;
    setWorkingPlan((prev) => {
      const normalized = normalizeLessonPlanStages(prev);
      return {
        ...normalized,
        stages: normalized.stages.map((s) => ({
          ...s,
          teacherActivities: s.teacherActivities ? renumberActivityText(s.teacherActivities) : '',
          learnerActivities: s.learnerActivities ? renumberActivityText(s.learnerActivities) : ''
        }))
      };
    });
    setStatusMessage("Numbered Teacher's Activity and Learner's Activity sequentially (1, 2, 3...) within each stage.");
  };

  const handleSaveWorkingPlan = () => {
    if (!isAdmin) return;
    const res = saveLessonPlanLocal(workingPlan, user?.uid);
    if (res.success) {
      setSavedPlans(getSavedLessonPlans(user?.uid));
      setStatusMessage('Saved working lesson plan locally.');
    } else {
      setStatusMessage(res.error || 'Could not save working lesson plan.');
    }
  };

  return (
    <section
      className="space-y-4"
      data-testid="admin-activities-bank-section"
    >
      <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              General Teaching and Learning Activities Bank (Admin Only)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Manage reusable activity sets, sample steps, and sequential auto-numbering privately inside the Admin Dashboard. None of these controls appear on the Teacher Create Lesson Plan page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoNumberAllStages}
              data-testid="auto-number-activities-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-emerald-50 hover:border-emerald-400 text-xs font-bold text-slate-800 cursor-pointer"
              title="Renumbers Teacher's Activity and Learner's Activity independently starting at 1 in each stage"
            >
              <span>Auto-Number (1, 2, 3...)</span>
            </button>
            <button
              type="button"
              onClick={handleSaveWorkingPlan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Working Plan</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <label htmlFor="admin-bank-target-plan" className="text-xs font-bold text-slate-700">
            Target Lesson Plan:
          </label>
          <select
            id="admin-bank-target-plan"
            value={savedPlans.some((p) => p.id === workingPlan.id) ? workingPlan.id : ''}
            onChange={(e) => handleSelectPlan(e.target.value)}
            className="min-w-[220px] max-w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
          >
            <option value="">Blank Draft Plan</option>
            {savedPlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.lessonTitle || p.subject || 'Untitled Lesson Plan'} {p.classGrade ? `(${p.classGrade})` : ''}
              </option>
            ))}
          </select>
        </div>

        {statusMessage && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            {statusMessage}
          </div>
        )}
      </div>

      <GeneralActivitiesBankPanel
        currentPlan={workingPlan}
        stageLabels={stageLabels}
        defaultOpen
        onApplyToLessonPlan={handleApplyActivityBank}
      />
    </section>
  );
};

