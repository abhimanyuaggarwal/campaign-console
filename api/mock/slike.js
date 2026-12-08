/* ═════ mock/slike.js — standing in for Slike's video pipeline. ═════

   The real pipeline takes a spot's master and comes back with an encoding ladder and the sound evened
   to −24. This stand-in cannot encode anything (the console never does — user call, 30 Nov 2026), so it
   answers after a short wait with the master itself at the ladder's sizes and says so: `stand_in`
   rides the answer and the creative sheet labels the copies as stand-ins. Nothing here is a number a
   seller will read as measured — the loudness the screens show is the one the browser measured.

   The ladder is Ad Manager's published one for 16:9 (support.google.com/admanager/answer/1181018).  */

import { finishEncoding } from '../encode.js';

const LADDER = [
  { width: 1920, height: 1080, kbps: 4000 },
  { width: 1280, height: 720, kbps: 2000 },
  { width: 854, height: 480, kbps: 1000 },
  { width: 640, height: 360, kbps: 400 },
];

export const ENCODE_MS = Number(process.env.MOCK_ENCODE_MS || 2500);

/* Its answers wait on timers, and a timer outlives the world it was set in — after a reset the ids are
   re-issued, so a late answer would land on a NEW world's creative (UAT S12). A reset drops them all. */
const waiting = new Set();

export function mockSlike(job) {
  const t = setTimeout(() => {
    waiting.delete(t);
    finishEncoding(job.creative_id, job.version, {
      ok: true, stand_in: true, loudness_out: -24,
      renditions: LADDER.map(r => ({ ...r, url: job.url, type: 'video/mp4' })),
    });
  }, ENCODE_MS);
  waiting.add(t);
}

export function forgetSlike() {
  for (const t of waiting) clearTimeout(t);
  waiting.clear();
}

/* For a seeded spot: already through the pipeline. */
export const encodedNow = url => ({
  state: 'done', at: Date.now() - 4 * 864e5, stand_in: true, loudness_out: -24,
  renditions: LADDER.map(r => ({ ...r, url, type: 'video/mp4' })),
});
