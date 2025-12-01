'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { user as userApi } from '@/lib/api';
import toast from 'react-hot-toast';
import Link from 'next/link';

export default function ProfilePage() {
  const { user, loading, refreshProfile, logout } = useAuth();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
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
  });

  useEffect(() => {
    if (!loading && !user) {
      router.push('/auth/login');
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        phone: user.phone || '',
        linkedinUrl: user.linkedinUrl || '',
        githubUrl: user.githubUrl || '',
        portfolioUrl: user.portfolioUrl || '',
        currentCompany: user.currentCompany || '',
        currentTitle: user.currentTitle || '',
        targetRole: user.targetRole || '',
        experienceLevel: user.experienceLevel || '',
        yearsExperience: user.yearsExperience?.toString() || '',
        skills: user.skills?.join(', ') || '',
        education: user.education || '',
        certifications: user.certifications?.join(', ') || '',
        salaryExpectation: user.salaryExpectation?.toString() || '',
        willingToRelocate: user.willingToRelocate || false,
      });
    }
  }, [user]);

  const handleSave = async () => {
    try {
      await userApi.updateProfile({
        name: formData.name,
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
        salaryExpectation: formData.salaryExpectation ? parseInt(formData.salaryExpectation) : undefined,
        willingToRelocate: formData.willingToRelocate,
      });
      await refreshProfile();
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

  if (loading) {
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
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <Link href="/jobs">
            <h1 className="text-2xl font-bold text-white cursor-pointer">JobsAI</h1>
          </Link>
          <div className="flex gap-4 items-center">
            <Link
              href="/jobs"
              className="text-indigo-100 hover:text-white transition"
            >
              Swipe Jobs
            </Link>
            <Link
              href="/applications"
              className="text-indigo-100 hover:text-white transition"
            >
              My Applications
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
                      setFormData({
                        name: user.name || '',
                        phone: user.phone || '',
                        linkedinUrl: user.linkedinUrl || '',
                        githubUrl: user.githubUrl || '',
                        portfolioUrl: user.portfolioUrl || '',
                        currentCompany: user.currentCompany || '',
                        currentTitle: user.currentTitle || '',
                        targetRole: user.targetRole || '',
                        experienceLevel: user.experienceLevel || '',
                        yearsExperience: user.yearsExperience?.toString() || '',
                        skills: user.skills?.join(', ') || '',
                        education: user.education || '',
                        certifications: user.certifications?.join(', ') || '',
                        salaryExpectation: user.salaryExpectation?.toString() || '',
                        willingToRelocate: user.willingToRelocate || false,
                      });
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
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center">
                    <svg
                      className="w-6 h-6 text-indigo-600"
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
                    <p className="font-medium text-gray-900">Resume uploaded</p>
                    <p className="text-sm text-gray-500">
                      {new Date().toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <label className="cursor-pointer text-indigo-600 hover:text-indigo-700 font-medium">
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
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-8 h-8 text-gray-400"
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
                <p className="text-gray-700 font-medium mb-2">
                  Upload your resume
                </p>
                <p className="text-sm text-gray-500 mb-4">
                  PDF or DOCX, up to 10MB
                </p>
                <label className="inline-block bg-indigo-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-indigo-700 transition cursor-pointer">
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
