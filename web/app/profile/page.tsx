'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { user as userApi, jobs as jobsApi } from '@/lib/api';
import toast from 'react-hot-toast';
import Link from 'next/link';

interface ApplicationStats {
  total: number;
  byStatus: Record<string, number>;
  recentApplications: Array<{
    id: string;
    status: string;
    createdAt: string;
    job: { title: string; company: string };
  }>;
}

export default function ProfilePage() {
  const { user, loading, refreshProfile, logout } = useAuth();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [appProfile, setAppProfile] = useState<any | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [appStats, setAppStats] = useState<ApplicationStats | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    location: '',
    phone: '',
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    currentCompany: '',
    currentTitle: '',
    targetRole: '',
    experienceLevel: '',
    yearsExperience: '',
    skills: '',
    education: '',
    certifications: '',
    salaryExpectation: '',
    willingToRelocate: false,
    workAuthorization: '',
    visaSponsorshipNeeded: false,
    openToRelocation: false,
    preferredLocations: '',
    qnaWhyThisRole: '',
    qnaTellMeAboutYourself: '',
    qnaStrengths: '',
    qnaProjectHighlight: '',
    qnaCareerGoals: '',
  });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user && !loading) {
      setProfileLoading(false);
    }
  }, [user, loading]);

  const hydrateForm = (userData: any, profileData?: any) => {
    setFormData({
      name: userData?.name || profileData?.fullName || '',
      location: profileData?.location || userData?.location || '',
      phone: userData?.phone || profileData?.phone || '',
      linkedinUrl: userData?.linkedinUrl || profileData?.linkedin || '',
      githubUrl: userData?.githubUrl || profileData?.github || '',
      portfolioUrl: userData?.portfolioUrl || profileData?.portfolioUrl || '',
      currentCompany: userData?.currentCompany || '',
      currentTitle: userData?.currentTitle || '',
      targetRole: userData?.targetRole || '',
      experienceLevel: userData?.experienceLevel || '',
      yearsExperience: userData?.yearsExperience?.toString() || '',
      skills: userData?.skills?.join(', ') || '',
      education: userData?.education || '',
      certifications: userData?.certifications?.join(', ') || '',
      salaryExpectation: userData?.salaryExpectation?.toString() || profileData?.salaryExpectation?.toString() || '',
      willingToRelocate: userData?.willingToRelocate || false,
      workAuthorization: profileData?.workAuthorization || userData?.workAuthorization || '',
      visaSponsorshipNeeded: profileData?.visaSponsorshipNeeded ?? userData?.visaSponsorshipNeeded ?? false,
      openToRelocation: profileData?.openToRelocation ?? userData?.openToRelocation ?? userData?.willingToRelocate ?? false,
      preferredLocations:
        profileData?.preferredLocations?.join(', ') ||
        userData?.preferredLocations?.join(', ') ||
        '',
      qnaWhyThisRole: profileData?.qna?.why_this_role || userData?.qnaWhyThisRole || '',
      qnaTellMeAboutYourself: profileData?.qna?.tell_me_about_yourself || userData?.qnaTellMeAboutYourself || '',
      qnaStrengths: profileData?.qna?.strengths || userData?.qnaStrengths || '',
      qnaProjectHighlight: profileData?.qna?.project_highlight || userData?.qnaProjectHighlight || '',
      qnaCareerGoals: profileData?.qna?.career_goals || userData?.qnaCareerGoals || '',
    });
  };

  useEffect(() => {
    if (user) {
      hydrateForm(user);
      loadApplicationProfile(user);
      loadApplicationStats();
    }
  }, [user]);

  const loadApplicationStats = async () => {
    try {
      const res = await jobsApi.getApplications();
      const applications = res.data || [];

      // Calculate stats
      const byStatus: Record<string, number> = {};
      applications.forEach((app: any) => {
        const status = app.status || 'UNKNOWN';
        byStatus[status] = (byStatus[status] || 0) + 1;
      });

      // Get recent applications (last 5)
      const sorted = [...applications].sort((a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const recentApplications = sorted.slice(0, 5).map((app: any) => ({
        id: app.id,
        status: app.status,
        createdAt: app.createdAt,
        job: {
          title: app.job?.title || 'Unknown Position',
          company: app.job?.company?.name || 'Unknown Company',
        },
      }));

      setAppStats({
        total: applications.length,
        byStatus,
        recentApplications,
      });
    } catch (err) {
      console.log('Failed to load application stats:', err);
    }
  };

  const loadApplicationProfile = async (currentUser = user) => {
    if (!currentUser) return;
    setProfileLoading(true);
    try {
      const res = await userApi.getApplicationProfile();
      setAppProfile(res.data);
      hydrateForm(currentUser, res.data);
    } catch {
      toast.error('Failed to load application profile');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const preferredLocations = formData.preferredLocations
        ? formData.preferredLocations.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      const salary = formData.salaryExpectation ? parseInt(formData.salaryExpectation) : undefined;

      await userApi.updateProfile({
        name: formData.name,
        location: formData.location,
        phone: formData.phone,
        linkedinUrl: formData.linkedinUrl,
        githubUrl: formData.githubUrl,
        portfolioUrl: formData.portfolioUrl,
        currentCompany: formData.currentCompany,
        currentTitle: formData.currentTitle,
        targetRole: formData.targetRole,
        experienceLevel: formData.experienceLevel,
        yearsExperience: formData.yearsExperience ? parseInt(formData.yearsExperience) : undefined,
        skills: formData.skills ? formData.skills.split(',').map(s => s.trim()).filter(Boolean) : [],
        education: formData.education,
        certifications: formData.certifications ? formData.certifications.split(',').map(c => c.trim()).filter(Boolean) : [],
        salaryExpectation: salary,
        willingToRelocate: formData.willingToRelocate,
        workAuthorization: formData.workAuthorization,
        visaSponsorshipNeeded: formData.visaSponsorshipNeeded,
        openToRelocation: formData.openToRelocation,
        preferredLocations,
        qnaWhyThisRole: formData.qnaWhyThisRole,
        qnaTellMeAboutYourself: formData.qnaTellMeAboutYourself,
        qnaStrengths: formData.qnaStrengths,
        qnaProjectHighlight: formData.qnaProjectHighlight,
        qnaCareerGoals: formData.qnaCareerGoals,
      });

      await userApi.updateApplicationProfile({
        fullName: formData.name,
        email: user?.email,
        phone: formData.phone,
        location: formData.location,
        workAuthorization: formData.workAuthorization,
        visaSponsorshipNeeded: formData.visaSponsorshipNeeded,
        openToRelocation: formData.openToRelocation,
        preferredLocations,
        salaryExpectation: salary,
        github: formData.githubUrl,
        linkedin: formData.linkedinUrl,
        portfolioUrl: formData.portfolioUrl,
        qna: {
          why_this_role: formData.qnaWhyThisRole,
          tell_me_about_yourself: formData.qnaTellMeAboutYourself,
          strengths: formData.qnaStrengths,
          project_highlight: formData.qnaProjectHighlight,
          career_goals: formData.qnaCareerGoals,
        },
      });
      await refreshProfile();
      await loadApplicationProfile();
      setEditing(false);
      toast.success('Profile updated!');
    } catch {
      toast.error('Failed to update profile');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.endsWith('.docx')) {
      toast.error('Please upload a PDF or DOCX file');
      return;
    }

    setUploading(true);
    try {
      await userApi.uploadResume(file);
      await refreshProfile();
      toast.success('Resume uploaded successfully!');
    } catch {
      toast.error('Failed to upload resume');
    } finally {
      setUploading(false);
    }
  };

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white">
      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur bg-white/5 border-b border-white/10">
        <div className="container mx-auto px-4 py-4 flex items-center">
          {/* Left nav links */}
          <div className="flex gap-4 items-center text-sm flex-1">
            <Link href="/jobs" className="text-indigo-100 hover:text-white transition">
              Swipe Jobs
            </Link>
            <Link href="/applications" className="text-indigo-100 hover:text-white transition">
              My Applications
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
      <main className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-2xl p-5">
            <div>
              <p className="text-xs uppercase tracking-wide text-indigo-200/80">Your identity</p>
              <h1 className="text-3xl font-bold">Profile</h1>
            </div>
            <div className="flex items-center gap-2 text-sm text-indigo-100/80">
              <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
              <span>Auto-apply ready</span>
            </div>
          </div>

          {/* Application Stats Card */}
          {appStats && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="text-xl font-semibold text-white mb-4">Application Statistics</h2>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div className="bg-white/5 rounded-xl p-4 text-center">
                  <p className="text-3xl font-bold text-white">{appStats.total}</p>
                  <p className="text-sm text-indigo-200/80">Total Applications</p>
                </div>
                <div className="bg-green-500/10 rounded-xl p-4 text-center">
                  <p className="text-3xl font-bold text-green-400">
                    {(appStats.byStatus['SUBMITTED'] || 0) + (appStats.byStatus['READY_TO_APPLY'] || 0)}
                  </p>
                  <p className="text-sm text-green-200/80">Submitted/Ready</p>
                </div>
                <div className="bg-blue-500/10 rounded-xl p-4 text-center">
                  <p className="text-3xl font-bold text-blue-400">
                    {(appStats.byStatus['PREPARING'] || 0) + (appStats.byStatus['CREATED'] || 0)}
                  </p>
                  <p className="text-sm text-blue-200/80">In Progress</p>
                </div>
                <div className="bg-red-500/10 rounded-xl p-4 text-center">
                  <p className="text-3xl font-bold text-red-400">{appStats.byStatus['FAILED'] || 0}</p>
                  <p className="text-sm text-red-200/80">Failed</p>
                </div>
              </div>

              {/* Recent Applications */}
              {appStats.recentApplications.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-white mb-3">Recent Applications</h3>
                  <div className="space-y-2">
                    {appStats.recentApplications.map((app) => (
                      <div
                        key={app.id}
                        className="flex items-center justify-between bg-white/5 rounded-lg p-3"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-white font-medium truncate">{app.job.title}</p>
                          <p className="text-sm text-indigo-200/80 truncate">{app.job.company}</p>
                        </div>
                        <div className="flex items-center gap-3 ml-4">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              app.status === 'SUBMITTED'
                                ? 'bg-green-500/20 text-green-300'
                                : app.status === 'READY_TO_APPLY'
                                ? 'bg-cyan-500/20 text-cyan-300'
                                : app.status === 'PREPARING'
                                ? 'bg-blue-500/20 text-blue-300'
                                : app.status === 'FAILED'
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-gray-500/20 text-gray-300'
                            }`}
                          >
                            {app.status.replace(/_/g, ' ')}
                          </span>
                          <span className="text-xs text-indigo-200/60">
                            {new Date(app.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Link
                    href="/applications"
                    className="inline-block mt-4 text-cyan-300 hover:text-white text-sm font-medium transition"
                  >
                    View all applications →
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Profile Info Card */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-white">
                Profile Information
              </h2>
              {!editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="text-cyan-300 hover:text-white font-medium"
                >
                  Edit Profile
                </button>
              )}
            </div>

            <div className="space-y-6">
              {/* Basic Information */}
              <div>
                <h3 className="text-lg font-medium text-white mb-3">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Name
                    </label>
                    {editing ? (
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      />
                    ) : (
                      <p className="text-white">{user?.name || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Email
                    </label>
                    <p className="text-white">{user?.email}</p>
                  </div>

              <div>
                <label className="block text-sm font-medium text-indigo-100 mb-1">
                  Phone
                </label>
                {editing ? (
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    placeholder="+1 (555) 123-4567"
                  />
                ) : (
                  <p className="text-white">{user?.phone || 'Not set'}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-indigo-100 mb-1">
                  Location
                </label>
                {editing ? (
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    placeholder="City, Country"
                  />
                ) : (
                  <p className="text-white">{formData.location || 'Not set'}</p>
                )}
              </div>
            </div>
          </div>

              {/* Contact Links */}
              <div>
                <h3 className="text-lg font-medium text-white mb-3">Professional Links</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      LinkedIn URL
                    </label>
                    {editing ? (
                      <input
                        type="url"
                        value={formData.linkedinUrl}
                        onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="https://linkedin.com/in/username"
                      />
                    ) : (
                      <p className="text-white">{user?.linkedinUrl || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      GitHub URL
                    </label>
                    {editing ? (
                      <input
                        type="url"
                        value={formData.githubUrl}
                        onChange={(e) => setFormData({ ...formData, githubUrl: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="https://github.com/username"
                      />
                    ) : (
                      <p className="text-white">{user?.githubUrl || 'Not set'}</p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Portfolio URL
                    </label>
                    {editing ? (
                      <input
                        type="url"
                        value={formData.portfolioUrl}
                        onChange={(e) => setFormData({ ...formData, portfolioUrl: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="https://yourportfolio.com"
                      />
                    ) : (
                      <p className="text-white">{user?.portfolioUrl || 'Not set'}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Current Employment */}
              <div>
                <h3 className="text-lg font-medium text-white mb-3">Current Employment</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Current Company
                    </label>
                    {editing ? (
                      <input
                        type="text"
                        value={formData.currentCompany}
                        onChange={(e) => setFormData({ ...formData, currentCompany: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="Acme Corp"
                      />
                    ) : (
                      <p className="text-white">{user?.currentCompany || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Current Title
                    </label>
                    {editing ? (
                      <input
                        type="text"
                        value={formData.currentTitle}
                        onChange={(e) => setFormData({ ...formData, currentTitle: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="Senior Software Engineer"
                      />
                    ) : (
                      <p className="text-white">{user?.currentTitle || 'Not set'}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Career Goals */}
              <div>
                <h3 className="text-lg font-medium text-white mb-3">Career Goals</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Target Role
                    </label>
                    {editing ? (
                      <input
                        type="text"
                        value={formData.targetRole}
                        onChange={(e) => setFormData({ ...formData, targetRole: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="Backend Engineer, Data Scientist, etc."
                      />
                    ) : (
                      <p className="text-white">{user?.targetRole || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Experience Level
                    </label>
                    {editing ? (
                      <select
                        value={formData.experienceLevel}
                        onChange={(e) => setFormData({ ...formData, experienceLevel: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      >
                        <option value="">Select level</option>
                        <option value="entry">Entry Level</option>
                        <option value="mid">Mid Level</option>
                        <option value="senior">Senior Level</option>
                        <option value="lead">Lead</option>
                        <option value="principal">Principal</option>
                      </select>
                    ) : (
                      <p className="text-white capitalize">{user?.experienceLevel || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Years of Experience
                    </label>
                    {editing ? (
                      <input
                        type="number"
                        value={formData.yearsExperience}
                        onChange={(e) => setFormData({ ...formData, yearsExperience: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="5"
                        min="0"
                      />
                    ) : (
                      <p className="text-white">{user?.yearsExperience ? `${user.yearsExperience} years` : 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Salary Expectation (USD)
                    </label>
                    {editing ? (
                      <input
                        type="number"
                        value={formData.salaryExpectation}
                        onChange={(e) => setFormData({ ...formData, salaryExpectation: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        placeholder="120000"
                        min="0"
                        step="1000"
                      />
                    ) : (
                      <p className="text-white">{user?.salaryExpectation ? `$${user.salaryExpectation.toLocaleString()}` : 'Not set'}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Skills & Qualifications */}
              <div>
                <h3 className="text-lg font-medium text-white mb-3">Skills & Qualifications</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Skills (comma-separated)
                    </label>
                    {editing ? (
                      <textarea
                        value={formData.skills}
                        onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        rows={3}
                        placeholder="React, Node.js, Python, PostgreSQL, AWS"
                      />
                    ) : (
                      <p className="text-white">{user?.skills?.join(', ') || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Education
                    </label>
                    {editing ? (
                      <textarea
                        value={formData.education}
                        onChange={(e) => setFormData({ ...formData, education: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        rows={2}
                        placeholder="BS Computer Science, Stanford University, 2020"
                      />
                    ) : (
                      <p className="text-white">{user?.education || 'Not set'}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-indigo-100 mb-1">
                      Certifications (comma-separated)
                    </label>
                    {editing ? (
                      <textarea
                        value={formData.certifications}
                        onChange={(e) => setFormData({ ...formData, certifications: e.target.value })}
                        className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                        rows={2}
                        placeholder="AWS Certified Developer, Google Cloud Professional"
                      />
                    ) : (
                      <p className="text-white">{user?.certifications?.join(', ') || 'Not set'}</p>
                    )}
                  </div>
                </div>
              </div>

          {/* Preferences */}
          <div>
            <h3 className="text-lg font-medium text-white mb-3">Preferences</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-indigo-100 mb-1">
                    Work authorization
                  </label>
                  {editing ? (
                    <input
                      type="text"
                      value={formData.workAuthorization}
                      onChange={(e) => setFormData({ ...formData, workAuthorization: e.target.value })}
                      className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      placeholder="US Citizen, H1B, etc."
                    />
                  ) : (
                    <p className="text-white">{formData.workAuthorization || 'Not set'}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-indigo-100 mb-1">
                    Preferred locations (comma-separated)
                  </label>
                  {editing ? (
                    <input
                      type="text"
                      value={formData.preferredLocations}
                      onChange={(e) => setFormData({ ...formData, preferredLocations: e.target.value })}
                      className="w-full px-4 py-2 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                      placeholder="Remote, San Francisco, New York"
                    />
                  ) : (
                    <p className="text-white">{formData.preferredLocations || 'Not set'}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="willingToRelocate"
                    checked={formData.willingToRelocate}
                    onChange={(e) => setFormData({ ...formData, willingToRelocate: e.target.checked })}
                    disabled={!editing}
                    className="h-4 w-4 text-indigo-400 focus:ring-indigo-300 border-white/30 rounded bg-white/10"
                  />
                  <label htmlFor="willingToRelocate" className="ml-2 block text-sm text-indigo-100">
                    Willing to relocate
                  </label>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="openToRelocation"
                    checked={formData.openToRelocation}
                    onChange={(e) => setFormData({ ...formData, openToRelocation: e.target.checked })}
                    disabled={!editing}
                    className="h-4 w-4 text-indigo-400 focus:ring-indigo-300 border-white/30 rounded bg-white/10"
                  />
                  <label htmlFor="openToRelocation" className="ml-2 block text-sm text-indigo-100">
                    Open to relocation
                  </label>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="visaSponsorshipNeeded"
                    checked={formData.visaSponsorshipNeeded}
                    onChange={(e) => setFormData({ ...formData, visaSponsorshipNeeded: e.target.checked })}
                    disabled={!editing}
                    className="h-4 w-4 text-indigo-400 focus:ring-indigo-300 border-white/30 rounded bg-white/10"
                  />
                  <label htmlFor="visaSponsorshipNeeded" className="ml-2 block text-sm text-indigo-100">
                    Needs visa sponsorship
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

          {/* Application Q&A Seeds Section */}
          <div className="border-t border-white/10 pt-6 mt-6">
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-white mb-2">Application Q&A Seeds</h3>
              <p className="text-sm text-indigo-200/70">
                These snippets are used by the AI orchestrator to prefill open-ended questions. Keep them concise and honest.
              </p>
            </div>

            {/* Q&A Items - Stack vertically for better readability */}
            <div className="space-y-6">
              {/* Why this role - Full width as it's the primary question */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <label className="block text-sm font-semibold text-indigo-100 mb-2">
                  🎯 Why this role?
                </label>
                {editing ? (
                  <textarea
                    value={formData.qnaWhyThisRole}
                    onChange={(e) => setFormData({ ...formData, qnaWhyThisRole: e.target.value })}
                    className="w-full px-4 py-3 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent placeholder:text-indigo-200/40"
                    rows={3}
                    placeholder="A short blurb about why this company and role appeals to you..."
                  />
                ) : (
                  <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{formData.qnaWhyThisRole || <span className="text-indigo-200/50 italic">Not set</span>}</p>
                )}
              </div>

              {/* Tell me about yourself */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <label className="block text-sm font-semibold text-indigo-100 mb-2">
                  👤 Tell me about yourself
                </label>
                {editing ? (
                  <textarea
                    value={formData.qnaTellMeAboutYourself}
                    onChange={(e) => setFormData({ ...formData, qnaTellMeAboutYourself: e.target.value })}
                    className="w-full px-4 py-3 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent placeholder:text-indigo-200/40"
                    rows={3}
                    placeholder="A brief introduction about your background and experience..."
                  />
                ) : (
                  <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{formData.qnaTellMeAboutYourself || <span className="text-indigo-200/50 italic">Not set</span>}</p>
                )}
              </div>

              {/* Strengths */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <label className="block text-sm font-semibold text-indigo-100 mb-2">
                  💪 Strengths
                </label>
                {editing ? (
                  <textarea
                    value={formData.qnaStrengths}
                    onChange={(e) => setFormData({ ...formData, qnaStrengths: e.target.value })}
                    className="w-full px-4 py-3 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent placeholder:text-indigo-200/40"
                    rows={3}
                    placeholder="Your key strengths and what makes you stand out..."
                  />
                ) : (
                  <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{formData.qnaStrengths || <span className="text-indigo-200/50 italic">Not set</span>}</p>
                )}
              </div>

              {/* Project highlight */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <label className="block text-sm font-semibold text-indigo-100 mb-2">
                  🚀 Project highlight
                </label>
                {editing ? (
                  <textarea
                    value={formData.qnaProjectHighlight}
                    onChange={(e) => setFormData({ ...formData, qnaProjectHighlight: e.target.value })}
                    className="w-full px-4 py-3 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent placeholder:text-indigo-200/40"
                    rows={3}
                    placeholder="A project you're proud of and its impact..."
                  />
                ) : (
                  <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{formData.qnaProjectHighlight || <span className="text-indigo-200/50 italic">Not set</span>}</p>
                )}
              </div>

              {/* Career goals */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-5">
                <label className="block text-sm font-semibold text-indigo-100 mb-2">
                  📈 Career goals
                </label>
                {editing ? (
                  <textarea
                    value={formData.qnaCareerGoals}
                    onChange={(e) => setFormData({ ...formData, qnaCareerGoals: e.target.value })}
                    className="w-full px-4 py-3 border border-white/20 rounded-lg bg-white/10 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent placeholder:text-indigo-200/40"
                    rows={3}
                    placeholder="Where you see yourself in the next few years..."
                  />
                ) : (
                  <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{formData.qnaCareerGoals || <span className="text-indigo-200/50 italic">Not set</span>}</p>
                )}
              </div>
            </div>
          </div>

            {editing && (
              <div className="flex gap-3 mt-6 pt-6 border-t border-white/10">
                <button
                  onClick={handleSave}
                  className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-2 rounded-lg font-semibold hover:scale-105 transition"
                >
                  Save Changes
                </button>
                <button
                  onClick={() => {
                    setEditing(false);
                    if (user) {
                      hydrateForm(user, appProfile);
                    }
                  }}
                  className="bg-white/10 text-white px-6 py-2 rounded-lg font-semibold hover:bg-white/15 transition"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Resume Card */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-xl font-semibold text-white mb-4">Resume</h2>

            {user?.resumeUrl ? (
              <div className="flex items-center justify-between p-4 bg-white/10 border border-white/20 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-indigo-500/20 border border-indigo-400/30 rounded-lg flex items-center justify-center">
                    <svg
                      className="w-6 h-6 text-indigo-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium text-white">Resume uploaded</p>
                    <p className="text-sm text-indigo-200/70">
                      {new Date().toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <label className="cursor-pointer text-cyan-300 hover:text-white font-medium transition">
                  Replace
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            ) : (
              <div className="border-2 border-dashed border-white/20 rounded-lg p-8 text-center">
                <div className="w-16 h-16 bg-white/10 border border-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-8 h-8 text-indigo-300"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                </div>
                <p className="text-white font-medium mb-2">
                  Upload your resume
                </p>
                <p className="text-sm text-indigo-200/70 mb-4">
                  PDF or DOCX, up to 10MB
                </p>
                <label className="inline-block bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-2 rounded-lg font-semibold hover:scale-105 transition cursor-pointer">
                  {uploading ? 'Uploading...' : 'Choose File'}
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
