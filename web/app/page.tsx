'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.push('/jobs');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 text-white">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-60">
          <div className="absolute -left-32 -top-20 h-72 w-72 bg-pink-500/50 blur-3xl rounded-full" />
          <div className="absolute right-10 top-10 h-64 w-64 bg-cyan-400/40 blur-3xl rounded-full" />
          <div className="absolute left-1/2 bottom-0 h-72 w-72 bg-indigo-500/40 blur-3xl rounded-full" />
        </div>

        <div className="relative container mx-auto px-6 py-16">
          <div className="max-w-5xl mx-auto text-center">
            <p className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/10 text-sm uppercase tracking-wide">
              <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" /> Live auto-apply agent
            </p>
            <h1 className="text-5xl md:text-6xl font-black tracking-tight mt-6">
              Swipe. Submit. <span className="text-cyan-300">Celebrate.</span>
            </h1>
            <p className="text-lg md:text-xl text-indigo-100/90 mt-4 max-w-3xl mx-auto">
              A Gen Z-friendly job launcher with AI cover letters, automated applications, and a dashboard that actually slaps.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center mt-10">
              <Link
                href="/auth/signup"
                className="px-8 py-4 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white font-semibold shadow-lg shadow-pink-500/30 hover:scale-105 transition"
              >
                Get Started
              </Link>
              <Link
                href="/auth/login"
                className="px-8 py-4 rounded-2xl bg-white text-slate-900 font-semibold shadow-lg hover:scale-105 transition border border-white/20"
              >
                Sign In
              </Link>
            </div>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {[
                {
                  title: 'Swipe to Apply',
                  desc: 'Right to apply, left to skip. No forms. Just vibes.',
                  icon: (
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2" />
                    </svg>
                  ),
                },
                {
                  title: 'AI Auto-Apply',
                  desc: 'Cover letters and forms handled by the agent while you sleep.',
                  icon: (
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7h16M4 11h16M10 17h4m-6 4h8a2 2 0 002-2V5a2 2 0 00-2-2H8L4 7v12a2 2 0 002 2z" />
                    </svg>
                  ),
                },
                {
                  title: 'Track Everything',
                  desc: 'Statuses, screenshots, and metrics in one sleek dashboard.',
                  icon: (
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3v18h18M7 14l4-4 3 3 4-4" />
                    </svg>
                  ),
                },
              ].map((item) => (
                <div key={item.title} className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur shadow-lg">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-white/20 to-white/5 border border-white/20 flex items-center justify-center mb-4">
                    {item.icon}
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{item.title}</h3>
                  <p className="text-indigo-100/80">{item.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-16 grid gap-4 sm:grid-cols-3">
              {[
                { label: 'Avg applications/day', value: '5+', accent: 'from-cyan-400 to-blue-500' },
                { label: 'Submission success', value: '85%', accent: 'from-emerald-400 to-green-500' },
                { label: 'Interview lift', value: '3x', accent: 'from-pink-400 to-purple-500' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl bg-white/5 border border-white/10 p-5 text-left">
                  <p className="text-sm text-indigo-100/70">{stat.label}</p>
                  <p className={`text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r ${stat.accent}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
