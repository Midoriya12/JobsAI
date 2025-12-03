'use client';

import { motion, useMotionValue, useTransform, PanInfo, AnimatePresence } from 'framer-motion';
import { useState, type CSSProperties } from 'react';

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  createdAt?: string;
  source?: string;
}

interface JobCardProps {
  job: Job;
  onSwipe: (direction: 'LEFT' | 'RIGHT') => void;
  style?: CSSProperties;
}

// Threshold for triggering a swipe
const SWIPE_THRESHOLD = 100;
const EXIT_DISTANCE = 1200;

export default function JobCard({ job, onSwipe, style }: JobCardProps) {
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], [-25, 0, 25]);
  const cardOpacity = useTransform(x, [-300, -150, 0, 150, 300], [0.5, 1, 1, 1, 0.5]);

  // Swipe indicator opacity (shows "LIKE" or "SKIP" overlays)
  const likeOpacity = useTransform(x, [0, SWIPE_THRESHOLD], [0, 1]);
  const skipOpacity = useTransform(x, [-SWIPE_THRESHOLD, 0], [1, 0]);

  // Scale effect when dragging
  const scale = useTransform(x, [-200, 0, 200], [0.98, 1, 0.98]);

  // Derive concise bullet points and metadata from description
  const plainDescription = (job.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const highlightLines = (job.description || '')
    .replace(/<[^>]+>/g, '\n')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bullets =
    highlightLines.length > 0
      ? highlightLines.slice(0, 5)
      : ['No summary provided. Open the posting to view full details.'];

  const salaryMatch = plainDescription.match(/\$[\d,]+(?:\s?-\s?\$?[\d,]+)?/);
  const salary = salaryMatch ? salaryMatch[0] : 'See posting';

  const isPartTime = /part[-\s]?time/i.test(plainDescription);
  const isContract = /contract|temporary|temp/i.test(plainDescription);
  const roleType = isPartTime ? 'Part-time' : isContract ? 'Contract' : 'Full-time (likely)';

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const offsetX = info.offset.x;
    const velocityX = info.velocity.x;

    // Use both offset and velocity to determine if swipe should trigger
    const shouldSwipe = Math.abs(offsetX) > SWIPE_THRESHOLD || Math.abs(velocityX) > 500;

    if (shouldSwipe) {
      const direction = offsetX > 0 ? 'right' : 'left';
      setExitDirection(direction);

      // Call onSwipe after animation starts
      setTimeout(() => {
        onSwipe(direction === 'right' ? 'RIGHT' : 'LEFT');
      }, 100);
    }
    // If below threshold, the card will spring back automatically due to dragConstraints
  };

  // Exit animation variants
  const exitVariants = {
    left: {
      x: -EXIT_DISTANCE,
      rotate: -30,
      opacity: 0,
      transition: { duration: 0.4, ease: 'easeOut' as const }
    },
    right: {
      x: EXIT_DISTANCE,
      rotate: 30,
      opacity: 0,
      transition: { duration: 0.4, ease: 'easeOut' as const }
    }
  };

  return (
    <AnimatePresence>
      {!exitDirection ? (
        <motion.div
          key={job.id}
          style={{ x, rotate, opacity: cardOpacity, scale, ...style }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.9}
          onDragEnd={handleDragEnd}
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className="absolute w-full max-w-3xl cursor-grab active:cursor-grabbing"
          whileTap={{ cursor: 'grabbing' }}
        >
          {/* LIKE Overlay - shows when swiping right */}
          <motion.div
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-emerald-500/20 backdrop-blur-sm"
          >
            <div className="rotate-[-15deg] rounded-xl border-4 border-emerald-400 px-8 py-4">
              <span className="text-4xl font-black text-emerald-400">APPLY</span>
            </div>
          </motion.div>

          {/* SKIP Overlay - shows when swiping left */}
          <motion.div
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-rose-500/20 backdrop-blur-sm"
          >
            <div className="rotate-[15deg] rounded-xl border-4 border-rose-400 px-8 py-4">
              <span className="text-4xl font-black text-rose-400">SKIP</span>
            </div>
          </motion.div>

          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-indigo-900/60 p-8 text-white shadow-2xl backdrop-blur">
            <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-indigo-500/25 blur-3xl" />
            <div className="pointer-events-none absolute -left-20 bottom-0 h-52 w-52 rounded-full bg-cyan-400/15 blur-3xl" />

            <div className="relative space-y-6">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-emerald-100">
                  {job.source || 'Tech role'}
                </span>
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-white/90">
                  {job.location || 'Location not listed'}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-white/80">
                  Compensation: {salary}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-white/80">
                  {roleType}
                </span>
              </div>

              <div>
                <h2 className="text-3xl font-semibold leading-tight">{job.title}</h2>
                <p className="text-lg font-semibold text-indigo-100">{job.company}</p>
                <p className="text-sm text-white/70">
                  Quick read: role, company, and highlights below. Open the posting for salary and benefits.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs uppercase tracking-[0.2em] text-white/60">Highlights</h3>
                  <a
                    href={job.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-indigo-200 underline underline-offset-4 hover:text-white"
                  >
                    View posting
                  </a>
                </div>
                <ul className="space-y-2 text-sm text-white/90">
                  {bullets.map((b, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-300" />
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm text-white/80">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-white/60">Role type</p>
                  <p className="font-semibold">See posting (usually full-time)</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-white/60">Experience</p>
                  <p className="font-semibold">Check requirements in posting</p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-white/60">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  <span>Swipe right to queue AI prep</span>
                </div>
                <div className="hidden sm:flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  <span>Swipe left to skip</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      ) : (
        // Exit animation
        <motion.div
          key={`${job.id}-exit`}
          initial={{ x: 0, rotate: 0, opacity: 1 }}
          animate={exitVariants[exitDirection]}
          className="absolute w-full max-w-3xl"
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-indigo-900/60 p-8 text-white shadow-2xl backdrop-blur opacity-80">
            <div className="text-center py-8">
              <span className={`text-2xl font-bold ${exitDirection === 'right' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {exitDirection === 'right' ? '✓ Applied!' : '✗ Skipped'}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}


