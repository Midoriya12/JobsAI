'use client';

import { useEffect, useMemo, useState, useCallback, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { jobs as jobsApi } from '@/lib/api';
import toast from 'react-hot-toast';
import Link from 'next/link';
import UnknownFieldsModal from '@/components/UnknownFieldsModal';

interface Application {
  id: string;
  status: string;
  createdAt: string;
  coverLetter?: string;
  errorMessage?: string;
  lastError?: string;
  atsDetected?: string;
  confirmationScreenshotUrl?: string;
  formAnalysis?: any;
  aiStrategy?: any;
  agentLogs?: Array<{ timestamp: number; level: string; message: string; step?: string }> | any;
  filledFields?: Array<{ fieldLabel: string; fieldType: string; filledValue: string }> | any;
  screenshots?: Array<{ label: string; url: string; timestamp: number }> | any;
  submittedAt?: string;
  manualActionUrl?: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string;
    url?: string;
    description?: string;
  };
}

const statusStyles: Record<
  string,
  { badge: string; dot: string; label: string; icon: ReactNode }
> = {
  CREATED: {
    badge: 'bg-slate-100 text-slate-800',
    dot: 'bg-slate-400',
    label: 'Created',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="5" />
      </svg>
    ),
  },
  PREPARING: {
    badge: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-500',
    label: 'Preparing',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  READY_TO_APPLY: {
    badge: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-500',
    label: 'Ready',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
  USER_OPENED_FORM: {
    badge: 'bg-cyan-100 text-cyan-800',
    dot: 'bg-cyan-500',
    label: 'Opened',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  PENDING: {
    badge: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-500',
    label: 'Pending',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  SUBMITTED: {
    badge: 'bg-emerald-100 text-emerald-800',
    dot: 'bg-emerald-500',
    label: 'Submitted',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
  INTERVIEW: {
    badge: 'bg-blue-100 text-blue-800',
    dot: 'bg-blue-500',
    label: 'Interview',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16h6m-7 4h8a2 2 0 002-2v-6a2 2 0 00-2-2h-2l-2-2-2 2H7a2 2 0 00-2 2v6a2 2 0 002 2z" />
      </svg>
    ),
  },
  OFFER: {
    badge: 'bg-green-100 text-green-800',
    dot: 'bg-green-500',
    label: 'Offer',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  REJECTED: {
    badge: 'bg-red-100 text-red-800',
    dot: 'bg-red-500',
    label: 'Rejected',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    ),
  },
  FAILED: {
    badge: 'bg-gray-100 text-gray-800',
    dot: 'bg-gray-500',
    label: 'Failed',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
};

// Pipeline stages matching screenshot: Created → Preparing → Ready → (Failed/Submitted)
const pipelineStages = [
  { key: 'CREATED', label: 'Created', step: 1 },
  { key: 'PREPARING', label: 'Preparing', step: 2 },
  { key: 'READY_TO_APPLY', label: 'Ready', step: 3 },
];

// Get pipeline step index (0-2) based on status
const pipelineIndexForStatus = (status: string): number => {
  const normalized = status.toUpperCase();
  switch (normalized) {
    case 'CREATED':
      return 0;
    case 'PREPARING':
      return 1;
    case 'READY_TO_APPLY':
    case 'USER_OPENED_FORM':
    case 'SUBMITTED':
      return 2;
    case 'FAILED':
      return 3; // Failed - special case (after Ready)
    default:
      return 0;
  }
};

export default function ApplicationsPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Unknown fields modal state
  const [unknownFieldsModal, setUnknownFieldsModal] = useState<{
    isOpen: boolean;
    applicationId: string;
    fields: Array<{ name: string; label: string; type: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string }> }>;
    fieldValues: Record<string, string>;
  }>({
    isOpen: false,
    applicationId: '',
    fields: [],
    fieldValues: {},
  });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth/login');
    }
  }, [user, loading, router]);

  const loadApplications = useCallback(async (showToast = false) => {
    try {
      const response = await jobsApi.getApplications();
      setApplications(response.data);
      if (showToast) {
        toast.success('Applications refreshed');
      }
    } catch {
      if (showToast) {
        toast.error('Failed to load applications');
      }
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      setLoadingApps(true);
      loadApplications();
    }
  }, [user, loadApplications]);

  const hasInProgress = useMemo(
    () => applications.some(app => {
      const status = (app.status || '').toUpperCase();
      return status === 'CREATED' || status === 'PREPARING';
    }),
    [applications],
  );

  // Auto-refresh applications more aggressively while drafts are being prepared
  useEffect(() => {
    if (!user) return;

    const intervalMs = hasInProgress ? 3000 : 12000;
    const interval = setInterval(() => {
      loadApplications(false); // Silent refresh
    }, intervalMs);

    return () => clearInterval(interval);
  }, [user, loadApplications, hasInProgress]);

  // Auto-expand applications that are preparing to show real-time progress
  useEffect(() => {
    const preparingApp = applications.find(app => app.status === 'PREPARING' || app.status === 'CREATED');
    if (preparingApp && expandedId !== preparingApp.id) {
      setExpandedId(preparingApp.id);
    }
  }, [applications, expandedId]);

  const handleApplyNow = async (application: Application, skipUnknownCheck = false) => {
    if (!application.job.url) {
      toast.error('No job URL available');
      return;
    }

    setApplyingId(application.id);
    try {
      // Open job page immediately on user gesture to avoid popup blockers
      const openedWindow = window.open(application.job.url, '_blank');

      // Fetch the draft to check for unknown fields
      const draftResponse = await jobsApi.getApplicationDraft(application.id);
      const draft = draftResponse.data;
      const formSchema = draft.formSchema || draft.form_schema || {};
      const fieldValues = draft.fieldValues || draft.field_values || {};

      // Check for fields that need user input
      if (!skipUnknownCheck && formSchema.fields) {
        const unknownFields = formSchema.fields.filter((field: { name: string; selector?: string }) => {
          const value = fieldValues[field.name] || fieldValues[field.selector as string] || '';
          return !value || value === '__NEEDS_USER_INPUT__';
        });

        if (unknownFields.length > 0) {
          // Show modal for unknown fields
          setUnknownFieldsModal({
            isOpen: true,
            applicationId: application.id,
            fields: unknownFields,
            fieldValues,
          });
          setApplyingId(null);
          return;
        }
      }

      // Mark as USER_OPENED_FORM
      await jobsApi.markApplicationOpened(application.id);

      // Store application ID in localStorage for the autofill script
      localStorage.setItem('jobsai_pending_autofill', application.id);
      localStorage.setItem('jobsai_autofill_timestamp', Date.now().toString());
      // Also store structured payload for the Chrome extension auth-sync script
      localStorage.setItem(
        'jobsai_pending_apply',
        JSON.stringify({
          applicationId: application.id,
          jobUrl: application.job.url,
          timestamp: Date.now(),
        }),
      );

      // Generate the autofill script code
      const consoleCode = `(function(){var s=document.createElement('script');s.src='${window.location.origin}/autofill-runner.js?t='+Date.now();document.body.appendChild(s);})();`;

      // Copy to clipboard
      try {
        await navigator.clipboard.writeText(consoleCode);
        toast.success(
          '📋 Script copied! On the job page: Press F12 → Console → Paste → Enter',
          { duration: 10000 }
        );
      } catch {
        toast.success('Opening job page! Check browser console for autofill code.', { duration: 5000 });
        console.log('[JobsAI] Paste this in the job page console:');
        console.log(consoleCode);
      }

      if (!openedWindow) {
        toast.error('Pop-up blocked! Please allow pop-ups.');
        localStorage.removeItem('jobsai_pending_autofill');
        localStorage.removeItem('jobsai_autofill_timestamp');
        localStorage.removeItem('jobsai_pending_apply');
        return;
      }

      // Update UI
      await loadApplications();
    } catch (error) {
      console.error('Failed to open application:', error);
      toast.error('Failed to open application');
    } finally {
      setApplyingId(null);
    }
  };

  // Continue to apply after filling unknown fields
  const handleContinueApply = () => {
    const app = applications.find(a => a.id === unknownFieldsModal.applicationId);
    if (app) {
      handleApplyNow(app, true); // Skip unknown check since user just filled them
    }
  };

  const handleRetry = async (applicationId: string) => {
    setRetryingId(applicationId);
    try {
      await jobsApi.retryApplication(applicationId);
      toast.success('Application queued for retry!');
      await loadApplications();
    } catch (error) {
      console.error('Failed to retry application:', error);
      toast.error('Failed to retry application');
    } finally {
      setRetryingId(null);
    }
  };

  const [markingSubmittedId, setMarkingSubmittedId] = useState<string | null>(null);

  const handleMarkSubmitted = async (applicationId: string) => {
    setMarkingSubmittedId(applicationId);
    try {
      await jobsApi.markApplicationSubmitted(applicationId);
      toast.success('🎉 Application marked as submitted!');
      await loadApplications();
    } catch (error) {
      console.error('Failed to mark as submitted:', error);
      toast.error('Failed to mark as submitted');
    } finally {
      setMarkingSubmittedId(null);
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const statusOptions = [
    'ALL',
    'PENDING',
    'CREATED',
    'PREPARING',
    'READY_TO_APPLY',
    'USER_OPENED_FORM',
    'SUBMITTED',
    'INTERVIEW',
    'OFFER',
    'REJECTED',
    'FAILED',
  ];

  const ensureArray = <T,>(val: any): T[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val as T[];
    return [];
  };

  const filteredApplications = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const filtered = applications.filter((app) => {
      const matchesStatus =
        statusFilter === 'ALL' || app.status.toUpperCase() === statusFilter.toUpperCase();
      const matchesSearch =
        !normalizedSearch ||
        app.job.title.toLowerCase().includes(normalizedSearch) ||
        app.job.company.toLowerCase().includes(normalizedSearch) ||
        (app.job.location || '').toLowerCase().includes(normalizedSearch);
      return matchesStatus && matchesSearch;
    });

    return filtered.sort((a, b) => {
      const aDate = new Date(a.createdAt).getTime();
      const bDate = new Date(b.createdAt).getTime();
      return sortOrder === 'newest' ? bDate - aDate : aDate - bDate;
    });
  }, [applications, searchTerm, statusFilter, sortOrder]);

  const stats = useMemo(() => {
    const pendingStatuses = new Set([
      'CREATED',
      'PREPARING',
      'READY_TO_APPLY',
      'USER_OPENED_FORM',
      'PENDING',
      'SUBMITTED',
    ]);
    const totals = {
      total: applications.length,
      pending: 0,
      interview: 0,
      offer: 0,
    };

    applications.forEach((app) => {
      const status = app.status.toUpperCase();
      if (pendingStatuses.has(status)) totals.pending += 1;
      if (status === 'INTERVIEW') totals.interview += 1;
      if (status === 'OFFER') totals.offer += 1;
    });

    return totals;
  }, [applications]);

  const renderStatus = (status: string) => {
    const normalized = status.toUpperCase();
    const meta = statusStyles[normalized] || {
      badge: 'bg-gray-100 text-gray-800',
      dot: 'bg-gray-500',
      label: status,
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="5" />
        </svg>
      ),
    };
    return { ...meta, label: meta.label || status };
  };

  if (loading || loadingApps) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const hasApplications = applications.length > 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white">
      {/* Header with centered JobsAI */}
      <header className="sticky top-0 z-20 backdrop-blur bg-white/5 border-b border-white/10">
        <div className="container mx-auto px-5 py-4 flex items-center">
          {/* Left nav links */}
          <div className="flex gap-4 items-center text-sm flex-1">
            <Link href="/jobs" className="text-indigo-100 hover:text-white transition">
              Swipe Jobs
            </Link>
            <Link href="/profile" className="text-indigo-100 hover:text-white transition">
              Profile
            </Link>
          </div>

          {/* Centered logo */}
          <Link href="/jobs" className="flex-shrink-0">
            <h1 className="text-2xl font-bold text-white">JobsAI</h1>
          </Link>

          {/* Right side - logout */}
          <div className="flex gap-4 items-center text-sm flex-1 justify-end">
            <button
              onClick={logout}
              className="px-3 py-2 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <div className="px-5 py-10 bg-gradient-to-r from-indigo-900/60 via-purple-900/50 to-slate-900">
        <div className="container mx-auto max-w-6xl flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-wide text-indigo-200">Application tracker</p>
            <h1 className="text-3xl md:text-4xl font-bold mt-2">Stay on top of every application</h1>
            <p className="text-indigo-100/90 mt-3 max-w-2xl">
              See statuses at a glance, filter by stage, and jump straight to the roles that need your attention.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/jobs"
              className="bg-white text-slate-900 px-5 py-3 rounded-xl font-semibold shadow-lg hover:scale-105 transition"
            >
              Find more jobs
            </Link>
            <button
              onClick={() => loadApplications(true)}
              className="bg-white/10 border border-white/30 text-white px-5 py-3 rounded-xl font-semibold hover:bg-white/20 transition"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <main className="container mx-auto px-5 py-10 max-w-6xl space-y-6">
        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-4">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100/80">Total applications</p>
            <p className="text-3xl font-bold mt-2">{stats.total}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100/80">Pending review</p>
            <p className="text-3xl font-bold text-amber-300 mt-2">{stats.pending}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100/80">Interviews</p>
            <p className="text-3xl font-bold text-blue-300 mt-2">{stats.interview}</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100/80">Offers</p>
            <p className="text-3xl font-bold text-emerald-300 mt-2">{stats.offer}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 gap-3">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-indigo-100 uppercase mb-1">
                Search
              </label>
              <div className="relative">
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by job title, company, or location"
                  className="w-full px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white placeholder:text-indigo-200/70 focus:ring-2 focus:ring-cyan-400 focus:border-transparent"
                />
                <svg
                  className="w-4 h-4 text-indigo-200 absolute right-4 top-1/2 -translate-y-1/2"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M5 11a6 6 0 1112 0 6 6 0 01-12 0z" />
                </svg>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-indigo-100 uppercase mb-1">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white focus:ring-2 focus:ring-cyan-400 focus:border-transparent"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status} className="text-slate-900">
                    {status === 'ALL' ? 'All statuses' : statusStyles[status]?.label || status}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-indigo-100 uppercase mb-1">
                Sort
              </label>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                className="px-4 py-3 border border-white/10 rounded-xl bg-white/5 text-white focus:ring-2 focus:ring-cyan-400 focus:border-transparent"
              >
                <option value="newest" className="text-slate-900">Newest first</option>
                <option value="oldest" className="text-slate-900">Oldest first</option>
              </select>
            </div>
          </div>
        </div>

        {!hasApplications ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-3xl font-bold mx-auto mb-4">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold mb-2">No applications yet</h2>
            <p className="text-indigo-100/80 mb-6">Start swiping on jobs to build your application history.</p>
            <Link
              href="/jobs"
              className="inline-block bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-3 rounded-lg font-semibold hover:scale-105 transition"
            >
              Browse jobs
            </Link>
          </div>
        ) : filteredApplications.length === 0 ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-10 text-center">
            <h3 className="text-xl font-semibold mb-2">No matches found</h3>
            <p className="text-indigo-100/80">Try adjusting your filters or search keywords.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredApplications.map((application) => {
              const meta = renderStatus(application.status);
              const errorMessage = application.errorMessage || application.lastError;
              const normalizedStatus = application.status.toUpperCase();
              const stageIndex = pipelineIndexForStatus(application.status);
              const isFailed = normalizedStatus === 'FAILED';
              const isSubmitted = normalizedStatus === 'SUBMITTED';

              return (
                <div
                  key={application.id}
                  className="bg-slate-800/80 border border-slate-700 rounded-2xl p-6 hover:border-slate-600 transition"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    {/* Left side - Job info */}
                    <div className="flex items-start gap-4">
                      <div className="flex items-center justify-center h-12 w-12 rounded-full bg-slate-700 text-cyan-400 font-bold border border-slate-600">
                        {application.job.company.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="text-lg font-semibold text-white">{application.job.title}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium flex items-center gap-1 ${
                              isFailed ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                              isSubmitted ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              normalizedStatus === 'READY_TO_APPLY' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              'bg-slate-600/50 text-slate-300 border border-slate-500/30'
                            }`}
                          >
                            {meta.icon}
                            {isFailed ? 'Failed' : meta.label}
                          </span>
                        </div>
                        <p className="text-slate-300">{application.job.company}</p>
                        <div className="flex flex-wrap gap-3 text-sm text-slate-400 mt-2">
                          <span className="flex items-center gap-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            </svg>
                            {application.job.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            Applied {formatDate(application.createdAt)}
                          </span>
                          {application.job.url && (
                            <Link
                              href={application.job.url}
                              className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                              target="_blank"
                              rel="noreferrer"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14L21 3m0 0h-6m6 0v6M14 10H6a2 2 0 00-2 2v6a2 2 0 002 2h6a2 2 0 002-2v-8z" />
                              </svg>
                              View posting
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right side - Progress bar & actions */}
                    <div className="flex flex-col items-end gap-3 min-w-[300px]">
                      {/* Progress bar - matching screenshot exactly */}
                      <div className="flex items-center gap-1 w-full justify-end">
                        {pipelineStages.map((stage, idx) => {
                          const isComplete = stageIndex > idx || isSubmitted;
                          const isActive = stageIndex === idx && !isFailed;

                          return (
                            <div key={stage.key} className="flex items-center">
                              {/* Step circle */}
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                    isComplete
                                      ? 'bg-cyan-500 text-white'
                                      : isActive
                                        ? 'bg-cyan-500 text-white'
                                        : 'bg-slate-600 text-slate-400'
                                  }`}
                                >
                                  {isComplete ? (
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                    </svg>
                                  ) : (
                                    idx + 1
                                  )}
                                </div>
                                <span className={`text-[10px] mt-1 ${isComplete || isActive ? 'text-cyan-400' : 'text-slate-500'}`}>
                                  {stage.label}
                                </span>
                              </div>
                              {/* Connector line */}
                              {idx < pipelineStages.length - 1 && (
                                <div
                                  className={`w-8 h-0.5 mx-1 ${
                                    stageIndex > idx || isSubmitted ? 'bg-cyan-500' : 'bg-slate-600'
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}
                        {/* Final step - Failed or Submitted */}
                        <div className="flex items-center">
                          <div
                            className={`w-8 h-0.5 mx-1 ${
                              isFailed ? 'bg-red-500' : isSubmitted ? 'bg-cyan-500' : 'bg-slate-600'
                            }`}
                          />
                          <div className="flex flex-col items-center">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                                isFailed
                                  ? 'bg-red-500 text-white'
                                  : isSubmitted
                                    ? 'bg-emerald-500 text-white'
                                    : 'bg-slate-600 text-slate-400'
                              }`}
                            >
                              {isFailed ? (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              ) : isSubmitted ? (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                '4'
                              )}
                            </div>
                            <span className={`text-[10px] mt-1 ${isFailed ? 'text-red-400' : isSubmitted ? 'text-emerald-400' : 'text-slate-500'}`}>
                              {isFailed ? 'Failed' : 'Done'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex gap-2">
                        {/* Apply Now button - PERSISTENT! Shows for READY_TO_APPLY and USER_OPENED_FORM. Click as many times as you want! */}
                        {(normalizedStatus === 'READY_TO_APPLY' || normalizedStatus === 'USER_OPENED_FORM') && application.job.url && (
                          <button
                            onClick={() => handleApplyNow(application)}
                            disabled={applyingId === application.id}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm rounded-lg font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                            title="Click to open job page with autofill. You can click this multiple times!"
                          >
                            {applyingId === application.id ? (
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                              </svg>
                            )}
                            {normalizedStatus === 'USER_OPENED_FORM' ? 'Apply Again' : 'Apply Now'}
                          </button>
                        )}
                        {/* Retry button - show for FAILED applications */}
                        {isFailed && (
                          <button
                            onClick={() => handleRetry(application.id)}
                            disabled={retryingId === application.id}
                            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white text-sm rounded-lg font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            {retryingId === application.id ? (
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                            )}
                            Retry
                          </button>
                        )}
                        {/* Mark as Submitted button - show for USER_OPENED_FORM */}
                        {normalizedStatus === 'USER_OPENED_FORM' && (
                          <button
                            onClick={() => handleMarkSubmitted(application.id)}
                            disabled={markingSubmittedId === application.id}
                            className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded-lg font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            {markingSubmittedId === application.id ? (
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                            Mark as Submitted
                          </button>
                        )}
                        {/* Apply Again button for SUBMITTED applications - allows re-applying */}
                        {normalizedStatus === 'SUBMITTED' && application.job.url && (
                          <button
                            onClick={() => handleApplyNow(application)}
                            disabled={applyingId === application.id}
                            className="px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white text-sm rounded-lg font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
                            title="Reopen the job application page"
                          >
                            {applyingId === application.id ? (
                              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                            )}
                            Reopen Application
                          </button>
                        )}
                        {/* Details button */}
                        <button
                          onClick={() => setExpandedId(expandedId === application.id ? null : application.id)}
                          className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg font-medium flex items-center gap-2 transition"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                          Details
                        </button>
                      </div>

                      {/* Error message */}
                      {errorMessage && (
                        <div className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 text-sm text-amber-300 max-w-md">
                          <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <span className="flex-1">
                            {errorMessage}{' '}
                            {errorMessage.toLowerCase().includes('profile incomplete') && (
                              <Link href="/profile" className="underline text-cyan-300 ml-1">Fix profile</Link>
                            )}
                          </span>
                        </div>
                      )}

                      {/* Manual action link */}
                      {application.manualActionUrl && (
                        <Link
                          href={application.manualActionUrl}
                          className="text-sm text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                          </svg>
                          Resolve manual step
                        </Link>
                      )}
                    </div>
                  </div>

                  {expandedId === application.id && (
                    <div className="mt-5 space-y-4 bg-white/5 border border-white/10 rounded-xl p-4">
                      <div className="grid gap-3 md:grid-cols-3 text-sm text-indigo-100/90">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70">ATS detected</p>
                          <p className="font-semibold">{application.atsDetected || 'Unknown'}</p>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70">Submitted at</p>
                          <p className="font-semibold">
                            {application.submittedAt ? formatDate(application.submittedAt) : 'Pending/failed'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70">Confirmation</p>
                          {application.confirmationScreenshotUrl ? (
                            <Link
                              href={application.confirmationScreenshotUrl}
                              className="text-cyan-300 hover:text-cyan-200 underline"
                              target="_blank"
                              rel="noreferrer"
                            >
                              View screenshot
                            </Link>
                          ) : (
                            <p className="font-semibold text-indigo-100/80">Not captured</p>
                          )}
                        </div>
                      </div>

                      {application.coverLetter && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70 mb-2">Cover letter used</p>
                          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-indigo-50 max-h-52 overflow-y-auto whitespace-pre-wrap">
                            {application.coverLetter}
                          </div>
                        </div>
                      )}

                      {ensureArray<{ fieldLabel: string; fieldType: string; filledValue: string }>(application.filledFields).length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70 mb-2">Fields filled</p>
                          <div className="grid gap-2 md:grid-cols-2">
                            {ensureArray<{ fieldLabel: string; fieldType: string; filledValue: string }>(application.filledFields).map((f, idx) => (
                              <div key={idx} className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm">
                                <p className="font-semibold text-white">{f.fieldLabel || '(unnamed field)'}</p>
                                <p className="text-xs text-indigo-200/80">Type: {f.fieldType}</p>
                                <p className="text-indigo-100/90 mt-1 break-words">
                                  {f.filledValue?.length > 120 ? f.filledValue.slice(0, 120) + '…' : f.filledValue}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {ensureArray<{ timestamp: number; level: string; message: string; step?: string }>(application.agentLogs).length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70 mb-2">Agent Activity Log</p>
                          <div className="rounded-lg border border-white/10 bg-black/40 p-3 max-h-72 overflow-y-auto text-sm space-y-2 font-mono">
                            {ensureArray<{ timestamp: number; level: string; message: string; step?: string }>(application.agentLogs).map((log, idx) => (
                              <div key={idx} className={`flex items-start gap-2 p-2 rounded ${log.level === 'error' ? 'bg-red-900/30 border border-red-500/30' : 'bg-white/5'}`}>
                                <span className="text-indigo-400 text-xs whitespace-nowrap">
                                  {new Date(log.timestamp).toLocaleTimeString()}
                                </span>
                                {log.step && (
                                  <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                                    log.step.includes('ERROR') ? 'bg-red-500/30 text-red-300' :
                                    log.step.includes('COMPLETE') ? 'bg-emerald-500/30 text-emerald-300' :
                                    'bg-cyan-500/30 text-cyan-300'
                                  }`}>
                                    {log.step.replace(/_/g, ' ')}
                                  </span>
                                )}
                                <span className={`flex-1 ${log.level === 'error' ? 'text-red-200' : 'text-indigo-50'}`}>
                                  {log.message}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {ensureArray<{ label: string; url: string; timestamp: number }>(application.screenshots).length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70 mb-2">Screenshots</p>
                          <div className="grid md:grid-cols-3 gap-2 text-sm">
                            {ensureArray<{ label: string; url: string; timestamp: number }>(application.screenshots).map((s, idx) => (
                              <div key={idx} className="rounded-lg border border-white/10 bg-white/5 p-3">
                                <p className="font-semibold text-white">{s.label}</p>
                                <p className="text-xs text-indigo-200/70 mb-2">
                                  {new Date(s.timestamp || Date.now()).toLocaleString()}
                                </p>
                                <Link
                                  href={s.url}
                                  className="text-cyan-300 hover:text-cyan-200 underline"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open
                                </Link>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Unknown Fields Modal */}
      <UnknownFieldsModal
        isOpen={unknownFieldsModal.isOpen}
        onClose={() => setUnknownFieldsModal({ ...unknownFieldsModal, isOpen: false })}
        applicationId={unknownFieldsModal.applicationId}
        fields={unknownFieldsModal.fields}
        fieldValues={unknownFieldsModal.fieldValues}
        onFieldsUpdated={handleContinueApply}
      />
    </div>
  );
}
