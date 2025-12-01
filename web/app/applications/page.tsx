'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { jobs as jobsApi } from '@/lib/api';
import toast from 'react-hot-toast';
import Link from 'next/link';

interface Application {
  id: string;
  status: string;
  createdAt: string;
  coverLetter?: string;
  errorMessage?: string;
  atsDetected?: string;
  confirmationScreenshotUrl?: string;
  formAnalysis?: any;
  aiStrategy?: any;
  agentLogs?: Array<{ timestamp: number; level: string; message: string }> | any;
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

export default function ApplicationsPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      loadApplications();
    }
  }, [user]);

  const loadApplications = async () => {
    setLoadingApps(true);
    try {
      const response = await jobsApi.getApplications();
      setApplications(response.data);
    } catch {
      toast.error('Failed to load applications');
    } finally {
      setLoadingApps(false);
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const statusOptions = ['ALL', 'PENDING', 'SUBMITTED', 'INTERVIEW', 'OFFER', 'REJECTED', 'FAILED'];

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
    const pendingStatuses = new Set(['PENDING', 'SUBMITTED']);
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
      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur bg-white/5 border-b border-white/10">
        <div className="container mx-auto px-5 py-4 flex justify-between items-center">
          <Link href="/jobs">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center font-bold">
                JA
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-indigo-200/70">Tracker</p>
                <h1 className="text-lg font-semibold">JobsAI</h1>
              </div>
            </div>
          </Link>
          <div className="flex gap-4 items-center text-sm">
            <Link href="/jobs" className="text-indigo-100 hover:text-white transition">
              Swipe Jobs
            </Link>
            <Link href="/profile" className="text-indigo-100 hover:text-white transition">
              Profile
            </Link>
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
              onClick={loadApplications}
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
              return (
                <div
                  key={application.id}
                  className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:border-white/20 transition"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div className="flex items-start gap-4">
                      <div className="flex items-center justify-center h-12 w-12 rounded-2xl bg-white/10 text-white font-semibold border border-white/10">
                        {application.job.company.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-xl font-semibold">{application.job.title}</h3>
                          <span
                            className={`px-3 py-1 rounded-full text-sm font-medium flex items-center gap-2 ${meta.badge}`}
                          >
                            {meta.icon}
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-indigo-100/80">{application.job.company}</p>
                        <div className="flex flex-wrap gap-3 text-sm text-indigo-100/70 mt-3">
                          <span className="flex items-center gap-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            {application.job.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            Applied {formatDate(application.createdAt)}
                          </span>
                          {application.job.url && (
                            <Link
                              href={application.job.url}
                              className="flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                              target="_blank"
                              rel="noreferrer"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14L21 3m0 0h-6m6 0v6M14 10H6a2 2 0 00-2 2v6a2 2 0 002 2h6a2 2 0 002-2v-8z" />
                              </svg>
                              View posting
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-start gap-3 w-full md:w-auto">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                        <span className="text-sm text-indigo-100/80">Current status</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-20 bg-white/10 rounded-full">
                          <div className={`h-2 rounded-full ${meta.dot}`} style={{ width: '70%' }} />
                        </div>
                        <span className="text-sm font-semibold">{meta.label}</span>
                      </div>
                      {application.errorMessage && (
                        <p className="text-sm text-red-200 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                          {application.errorMessage}
                        </p>
                      )}
                      {application.manualActionUrl && (
                        <Link
                          href={application.manualActionUrl}
                          className="text-sm text-cyan-300 underline hover:text-cyan-200"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Resolve CAPTCHA / manual step
                        </Link>
                      )}
                      <button
                        onClick={() => setExpandedId(expandedId === application.id ? null : application.id)}
                        className="text-sm px-3 py-2 rounded-lg bg-white/10 border border-white/15 hover:bg-white/20 transition"
                      >
                        {expandedId === application.id ? 'Hide AI run' : 'View AI run'}
                      </button>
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

                      {ensureArray<{ timestamp: number; level: string; message: string }>(application.agentLogs).length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-indigo-200/70 mb-2">Agent log</p>
                          <div className="rounded-lg border border-white/10 bg-black/30 p-3 max-h-60 overflow-y-auto text-sm space-y-1">
                            {ensureArray<{ timestamp: number; level: string; message: string }>(application.agentLogs).map((log, idx) => (
                              <div key={idx} className="flex gap-2">
                                <span className="text-indigo-300 text-xs">
                                  {new Date(log.timestamp).toLocaleTimeString()}
                                </span>
                                <span className="text-xs uppercase text-indigo-200/80">{log.level}</span>
                                <span className="text-indigo-50">{log.message}</span>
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
    </div>
  );
}
