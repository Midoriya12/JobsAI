'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { user as userApi } from '@/lib/api';
import toast from 'react-hot-toast';

const steps = [
  { id: 1, title: 'Basics', description: 'Tell us who you are' },
  { id: 2, title: 'Preferences', description: 'Your ideal roles & locations' },
  { id: 3, title: 'Resume', description: 'Upload your latest CV' },
];

export default function OnboardingPage() {
  const { user, loading, refreshProfile } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Step 1: Basic Info
  const [name, setName] = useState('');

  // Step 2: Job Preferences
  const [targetRole, setTargetRole] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');
  const [preferredLocations, setPreferredLocations] = useState<string[]>([]);
  const [locationInput, setLocationInput] = useState('');
  const [workAuthorization, setWorkAuthorization] = useState('');

  // Step 3: Resume
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeUploaded, setResumeUploaded] = useState(false);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace('/auth/login');
      return;
    }

    if (user.onboardingComplete) {
      router.replace('/jobs');
      return;
    }

    setName(user.name || '');
    setTargetRole(user.targetRole || '');
    setExperienceLevel(user.experienceLevel || '');
    setYearsExperience(
      user.yearsExperience !== undefined && user.yearsExperience !== null
        ? user.yearsExperience.toString()
        : '',
    );
    setPreferredLocations(user.preferredLocations || []);
    setWorkAuthorization(user.workAuthorization || '');
    setResumeUploaded(Boolean(user.resumeUrl));

    const hasPreferences =
      Boolean(user.targetRole) &&
      Boolean(user.experienceLevel) &&
      (user.yearsExperience ?? -1) >= 0 &&
      (user.preferredLocations?.length || 0) > 0 &&
      Boolean(user.workAuthorization);

    if (user.resumeUrl) {
      setStep(3);
    } else if (hasPreferences) {
      setStep(3);
    } else if (user.name) {
      setStep(2);
    }
  }, [user, loading, router]);

  const handleAddLocation = () => {
    const value = locationInput.trim();
    if (value && !preferredLocations.includes(value)) {
      setPreferredLocations([...preferredLocations, value]);
      setLocationInput('');
    }
  };

  const handleRemoveLocation = (loc: string) => {
    setPreferredLocations(preferredLocations.filter((l) => l !== loc));
  };

  const handleStep1Next = () => {
    if (!name.trim()) {
      toast.error('Please enter your name');
      return;
    }
    setStep(2);
  };

  const handleStep2Next = () => {
    const parsedYears = Number(yearsExperience);
    if (!targetRole.trim()) {
      toast.error('Please enter your target role');
      return;
    }
    if (!experienceLevel) {
      toast.error('Please select your experience level');
      return;
    }
    if (!yearsExperience || Number.isNaN(parsedYears) || parsedYears < 0) {
      toast.error('Please enter valid years of experience');
      return;
    }
    if (preferredLocations.length === 0) {
      toast.error('Please add at least one preferred location');
      return;
    }
    if (!workAuthorization) {
      toast.error('Please select your work authorization');
      return;
    }
    setStep(3);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.endsWith('.docx')) {
      toast.error('Please upload a PDF or DOCX file');
      return;
    }

    setResumeFile(file);
  };

  const handleUploadResume = async () => {
    if (!resumeFile) return;

    setUploading(true);
    try {
      await userApi.uploadResume(resumeFile);
      setResumeUploaded(true);
      setResumeFile(null);
      toast.success('Resume uploaded!');
    } catch {
      toast.error('Failed to upload resume');
    } finally {
      setUploading(false);
    }
  };

  const handleComplete = async () => {
    const parsedYears = Number(yearsExperience);
    if (!name.trim()) {
      setStep(1);
      toast.error('Please add your name');
      return;
    }
    if (
      !targetRole.trim() ||
      !experienceLevel ||
      preferredLocations.length === 0 ||
      !workAuthorization ||
      Number.isNaN(parsedYears)
    ) {
      setStep(2);
      toast.error('Please finish your preferences before completing setup');
      return;
    }
    if (!resumeUploaded) {
      setStep(3);
      toast.error('Please upload your resume first');
      return;
    }

    setSaving(true);
    try {
      await userApi.updateProfile({
        name,
        targetRole,
        experienceLevel,
        yearsExperience: parsedYears,
        preferredLocations,
        workAuthorization,
        onboardingComplete: true,
      });
      await refreshProfile();
      toast.success('Profile complete! Let\u2019s find you some jobs.');
      router.push('/jobs');
    } catch {
      toast.error('Failed to save profile');
    } finally {
      setSaving(false);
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
    <div className="relative min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-slate-100 overflow-hidden">
      <div className="absolute inset-0 opacity-50">
        <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-600 blur-3xl" />
        <div className="absolute right-0 top-10 h-64 w-64 rounded-full bg-blue-500 blur-3xl" />
        <div className="absolute left-1/3 bottom-0 h-56 w-56 rounded-full bg-cyan-400 blur-3xl" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 py-10 lg:py-16">
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2 bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur">
            <div className="flex items-center gap-3 mb-8">
              <div className="h-10 w-10 rounded-2xl bg-indigo-500/40 border border-white/20 flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2" />
                </svg>
              </div>
              <div>
                <p className="text-sm text-slate-200/70">Step {step} of 3</p>
                <h2 className="text-2xl font-semibold">Dial in your profile</h2>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-200">
              <div className="flex gap-3 items-start">
                <div className="h-9 w-9 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 11c1.657 0 3-1.343 3-3S13.657 5 12 5 9 6.343 9 8s1.343 3 3 3zm0 2c-2.21 0-4 1.343-4 3v1h8v-1c0-1.657-1.79-3-4-3z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-white">Personalized feed</p>
                  <p className="text-slate-300/80">We use your goals and preferred locations to curate the best matches.</p>
                </div>
              </div>

              <div className="flex gap-3 items-start">
                <div className="h-9 w-9 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-white">Auto-apply ready</p>
                  <p className="text-slate-300/80">Uploading your resume lets the AI agent submit applications immediately.</p>
                </div>
              </div>

              <div className="flex gap-3 items-start">
                <div className="h-9 w-9 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 13h6m-6-4h6m-9 8h12a2 2 0 002-2V7a2 2 0 00-2-2h-5.586a1 1 0 00-.707.293l-5.414 5.414A1 1 0 005 11.414V17a2 2 0 002 2z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-white">Progress tracking</p>
                  <p className="text-slate-300/80">Keep onboarding short—finish once and skip straight to the dashboard.</p>
                </div>
              </div>
            </div>

            <div className="mt-8 rounded-2xl bg-black/30 border border-white/10 p-4">
              <div className="flex items-center gap-3">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${resumeUploaded ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/10 text-white'}`}>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={resumeUploaded ? 'M5 13l4 4L19 7' : 'M12 4v16m8-8H4'} />
                  </svg>
                </div>
                <div>
                  <p className="text-sm text-slate-300">Resume status</p>
                  <p className="font-semibold text-white">
                    {resumeUploaded ? 'Uploaded and ready to use' : 'Upload to let us auto-apply'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 bg-white/5 text-white rounded-3xl shadow-2xl p-8 lg:p-10 border border-white/10 backdrop-blur-xl">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
              <div>
                <p className="text-sm text-slate-200/80">Onboarding</p>
                <h1 className="text-3xl font-bold text-white">Make your job feed smarter</h1>
              </div>
              <div className="flex items-center gap-2 rounded-full px-3 py-2 bg-white/10 text-white text-sm border border-white/10">
                <div className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-slate-100/90">Progress saved automatically</span>
              </div>
            </div>

            <div className="flex flex-col gap-4 mb-8">
              <div className="grid grid-cols-3 gap-3">
                {steps.map((s) => {
                  const active = step === s.id;
                  const done = step > s.id;
                  return (
                    <div
                      key={s.id}
                      className={`rounded-2xl border p-4 transition ${
                        active
                          ? 'border-indigo-400/60 bg-indigo-500/20 shadow-lg shadow-indigo-500/20'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-9 w-9 rounded-xl flex items-center justify-center text-sm font-semibold border ${
                            done
                              ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40'
                              : active
                                ? 'bg-indigo-600 text-white border-indigo-400/70'
                                : 'bg-white/10 text-slate-100 border-white/15'
                          }`}
                        >
                          {done ? (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                          ) : (
                            s.id
                          )}
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-slate-200/70">{s.title}</p>
                          <p className="text-sm text-slate-100/90">{s.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-slate-200/90 mb-2">
                    What\u2019s your name?
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/60 focus:ring-2 focus:ring-indigo-400 focus:border-transparent text-lg"
                  />
                </div>

                <button
                  onClick={handleStep1Next}
                  className="w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 text-white py-3 rounded-xl font-semibold hover:brightness-110 transition shadow-lg shadow-indigo-500/30"
                >
                  Continue to preferences
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-slate-200/90 mb-2">
                    What role are you looking for?
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Software Engineer, Product Manager, Data Analyst"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/60 focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-200/90 mb-2">
                      Experience Level
                    </label>
                    <select
                      value={experienceLevel}
                      onChange={(e) => setExperienceLevel(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    >
                      <option value="">Select level</option>
                      <option value="entry">Entry (0-2 years)</option>
                      <option value="mid">Mid (3-5 years)</option>
                      <option value="senior">Senior (6+ years)</option>
                      <option value="lead">Lead/Principal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-200/90 mb-2">
                      Years of Experience
                    </label>
                    <input
                      type="number"
                      value={yearsExperience}
                      onChange={(e) => setYearsExperience(e.target.value)}
                      placeholder="5"
                      min="0"
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/60 focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-200/90 mb-2">
                    Preferred Locations
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={locationInput}
                      onChange={(e) => setLocationInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddLocation())}
                      placeholder="San Francisco, Remote, New York"
                      className="flex-1 px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/60 focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                    />
                    <button
                      onClick={handleAddLocation}
                      className="px-4 py-3 bg-white/10 text-white rounded-xl border border-white/15 hover:bg-white/20 transition"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {preferredLocations.map((loc) => (
                      <span
                        key={loc}
                        className="bg-white/10 text-white px-3 py-1 rounded-full text-sm flex items-center gap-2 border border-white/15"
                      >
                        {loc}
                        <button
                          type="button"
                          onClick={() => handleRemoveLocation(loc)}
                          className="text-slate-200 hover:text-white"
                          aria-label={`Remove ${loc}`}
                        >
                          x
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-200/90 mb-2">
                    Work Authorization (US)
                  </label>
                  <select
                    value={workAuthorization}
                    onChange={(e) => setWorkAuthorization(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
                  >
                    <option value="">Select authorization</option>
                    <option value="citizen">US Citizen</option>
                    <option value="green_card">Green Card Holder</option>
                    <option value="h1b">H1B Visa</option>
                    <option value="opt">OPT/CPT</option>
                    <option value="require_sponsorship">Require Sponsorship</option>
                    <option value="no_authorization">No US Authorization</option>
                  </select>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setStep(1)}
                    className="flex-1 bg-white/10 text-white py-3 rounded-xl font-semibold border border-white/15 hover:bg-white/20 transition"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleStep2Next}
                    className="flex-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 text-white py-3 rounded-xl font-semibold hover:brightness-110 transition shadow-lg shadow-indigo-500/30"
                  >
                    Continue to resume
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-dashed border-white/20 p-8 bg-white/5 text-center text-white backdrop-blur-lg">
                  {!resumeUploaded ? (
                    <>
                      <div className="w-16 h-16 bg-white/10 rounded-2xl border border-white/20 flex items-center justify-center mx-auto mb-4 text-white">
                        <svg
                          className="w-8 h-8 text-white/80"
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
                      {resumeFile ? (
                        <div className="space-y-3">
                          <p className="text-white font-medium">{resumeFile.name}</p>
                          <button
                            onClick={handleUploadResume}
                            disabled={uploading}
                            className="bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 text-white px-6 py-2 rounded-xl font-semibold hover:brightness-110 transition disabled:opacity-50 shadow-lg shadow-indigo-500/30"
                          >
                            {uploading ? 'Uploading...' : 'Upload resume'}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-white font-medium">Upload your resume</p>
                          <p className="text-sm text-slate-200/80">PDF or DOCX, up to 10MB</p>
                          <label className="inline-block bg-white/10 text-white px-6 py-2 rounded-xl font-semibold border border-white/15 hover:bg-white/20 transition cursor-pointer">
                            Select file
                            <input
                              type="file"
                              accept=".pdf,.docx"
                              onChange={handleFileSelect}
                              className="hidden"
                            />
                          </label>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-100 border border-emerald-400/30 flex items-center justify-center">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <p className="text-lg font-semibold text-emerald-100">
                        Resume uploaded successfully
                      </p>
                      <p className="text-sm text-slate-200/80">
                        You can replace it anytime from your profile.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setStep(2)}
                    className="flex-1 bg-white/10 text-white py-3 rounded-xl font-semibold border border-white/15 hover:bg-white/20 transition"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleComplete}
                    disabled={saving || !resumeUploaded}
                    className="flex-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 text-white py-3 rounded-xl font-semibold hover:brightness-110 transition disabled:opacity-60 shadow-lg shadow-indigo-500/30"
                  >
                    {saving ? 'Saving...' : 'Complete setup'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}




