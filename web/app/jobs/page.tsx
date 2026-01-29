'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { jobs as jobsApi, user as userApi } from '@/lib/api';
import JobCard from '@/components/JobCard';
import toast from 'react-hot-toast';
import Link from 'next/link';

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
}

export default function JobsPage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileComplete, setProfileComplete] = useState<boolean>(false);
  const [profileMissing, setProfileMissing] = useState<string[]>([]);

  useEffect(() => {
    console.log('[JobsPage] Auth state:', { user: user?.email, loading, onboardingComplete: user?.onboardingComplete });

    if (!loading && !user) {
      console.log('[JobsPage] No user, redirecting to login');
      router.push('/auth/login');
      return;
    }

    // Skip onboarding check - allow all authenticated users
    console.log('[JobsPage] User authenticated, proceeding to load jobs');
  }, [user, loading, router]);

  useEffect(() => {
    if (user && !loading) {
      console.log('[JobsPage] Loading jobs for user:', user.email);
      checkProfile().then((ok) => {
        if (ok) {
          loadJobs();
        } else {
          setLoadingJobs(false);
        }
      });
    }
  }, [user, loading]);

  useEffect(() => {
    setCurrentIndex(0);
  }, [jobs.length]);

  const loadJobs = async () => {
    console.log('[JobsPage] Starting to load jobs...');
    setLoadingJobs(true);
    setError(null);

    try {
      console.log('[JobsPage] Calling API...');
      const response = await jobsApi.getJobs(20);
      console.log('[JobsPage] API response:', response.data.length, 'jobs');
      setJobs(response.data);
      setLoadingJobs(false);
    } catch (err: any) {
      console.error('[JobsPage] Error loading jobs:', err);
      const errorMsg = err.response?.data?.message || err.message || 'Failed to load jobs';
      setError(errorMsg);
      toast.error(errorMsg);
      setLoadingJobs(false);
    }
  };

  const checkProfile = async () => {
    try {
      const res = await userApi.getApplicationProfile();
      const profile = res.data || {};
      const missing: string[] = [];
      const name = profile.fullName || user?.name;
      if (!name) missing.push('full name');
      if (!(profile.email || user?.email)) missing.push('email');
      if (!(profile.phone || user?.phone)) missing.push('phone');
      if (!(profile.location || user?.location)) missing.push('location');
      if (!(profile.linkedin || user?.linkedinUrl)) missing.push('LinkedIn');
      if (!(profile.defaultResumeUrl || user?.resumeUrl)) missing.push('resume');
      const ok = missing.length === 0;
      setProfileComplete(ok);
      setProfileMissing(missing);
      return ok;
    } catch (err) {
      setProfileComplete(false);
      setProfileMissing(['profile data unavailable']);
      return false;
    }
  };

  const handleSwipe = async (direction: 'LEFT' | 'RIGHT') => {
    if (profileComplete === false) {
      toast.error('Complete your profile to enable AI drafts');
      router.push('/profile');
      return;
    }
    const job = jobs[currentIndex];
    if (!job) {
      toast.error('No job selected. Reloading feed...');
      await loadJobs();
      return;
    }

    // Optimistically advance the deck so UI doesn’t wait on the API
    setCurrentIndex((prev) => prev + 1);

    try {
      await jobsApi.swipe(job.id, direction);

      if (direction === 'RIGHT') {
        toast.success(`Saved ${job.company}. AI is preparing your draft.`);
      }
    } catch {
      toast.error('Failed to process swipe');
      // If it failed, roll back one step so user can retry
      setCurrentIndex((prev) => Math.max(prev - 1, 0));
    }

    // Load more jobs if running low
    if (currentIndex >= jobs.length - 5) {
      loadJobs();
    }
  };

  if (loading || loadingJobs) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-white text-sm">
            {loading ? 'Checking authentication...' : 'Loading jobs...'}
          </p>
          <p className="text-gray-400 text-xs mt-2">
            Check browser console (F12) if this takes too long
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900">
        <div className="text-center text-white max-w-md">
          <div className="text-red-500 text-5xl mb-4">⚠️</div>
          <h2 className="text-2xl font-bold mb-2">Error Loading Jobs</h2>
          <p className="text-gray-300 mb-4">{error}</p>
          <button
            onClick={() => loadJobs()}
            className="bg-indigo-600 px-6 py-3 rounded-lg hover:bg-indigo-700 transition"
          >
            Try Again
          </button>
          <p className="text-gray-400 text-sm mt-4">
            Or check the backend logs for more details
          </p>
        </div>
      </div>
    );
  }

  if (profileComplete === false) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white/5 border border-white/10 rounded-2xl p-8 text-center space-y-4">
          <h2 className="text-2xl font-bold">Complete your profile</h2>
          <p className="text-indigo-100/80">
            Add {profileMissing.join(', ')} to enable AI-powered drafts and job matching.
          </p>
          <Link
            href="/profile"
            className="inline-block bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-3 rounded-lg font-semibold hover:scale-105 transition"
          >
            Go to Profile
          </Link>
        </div>
      </div>
    );
  }

  const currentJob = jobs[currentIndex];
  const nextJob = jobs[currentIndex + 1];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white">
      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur bg-white/5 border-b border-white/10">
        <div className="container mx-auto px-5 py-4 flex items-center">
          {/* Left nav links */}
          <div className="flex gap-4 items-center text-sm flex-1">
            <Link href="/applications" className="text-indigo-100 hover:text-white transition">
              Applications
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

      {/* Main content */}
      <main className="container mx-auto px-5 py-10">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-2xl p-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-indigo-200/80">Swipe & auto-apply</p>
              <h2 className="text-2xl font-bold">Curated tech roles</h2>
            </div>
            <div className="flex items-center gap-2 text-sm text-indigo-100/80">
              <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
              <span>Agent ready</span>
            </div>
          </div>

          {currentJob ? (
            <div className="relative h-[720px] flex items-center justify-center">
              {nextJob && (
                <JobCard
                  key={`${nextJob.id}-next`}
                  job={nextJob}
                  onSwipe={() => {}}
                  style={{
                    opacity: 0.5,
                    scale: 0.95,
                    y: 28,
                    pointerEvents: 'none',
                    filter: 'blur(0.3px)',
                  }}
                />
              )}
              <JobCard key={currentJob.id} job={currentJob} onSwipe={handleSwipe} />
            </div>
          ) : (
            <div className="text-center py-20 bg-white/5 border border-white/10 rounded-3xl">
              <div className="w-16 h-16 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-3xl font-bold mx-auto mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold mb-2">No more jobs!</h2>
              <p className="text-indigo-100/80 mb-6">
                You&apos;ve seen all available jobs. Check back later for more.
              </p>
              <Link
                href="/applications"
                className="inline-block bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-3 rounded-lg font-semibold hover:scale-105 transition"
              >
                View My Applications
              </Link>
            </div>
          )}

          {/* Action buttons */}
          {/* Action buttons removed: rely on swipe gestures only to reduce overlap */}
        </div>
      </main>
    </div>
  );
}

