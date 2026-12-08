/* ═════ encode.js — handing a video spot's master to Slike, and taking its answer back. ═════

   User call, 30 Nov 2026: Slike's video pipeline prepares a spot for playback — the smaller copies a
   slow phone needs and the loudness evened to −24 — because Slike already does exactly that for every
   video we publish. The console keeps the master the agency sent and never encodes anything itself.

   The seam is two calls:
     · out — `submitForEncoding(job)` the moment a spot's bytes land (the master's URL, the version);
     · in  — `POST /v2/creatives/:id/encoded`, which Slike calls when it is done, with the renditions
             it made or the reason it could not.
   Until the answer arrives the version is `processing`: nothing can air it.

   The submitter is installed by whoever stands in for Slike — the mock (mock/slike.js) today, Slike's
   ingest API on the day it is wired. With no submitter, a job simply waits for its callback.         */

import { creative, promotePending } from './store.js';
import { safeMediaUrl } from './validate.js';

let submitter = null;
export const useEncoder = fn => { submitter = fn; };
export const submitForEncoding = job => (submitter ? submitter(job) : null);

/* The version of a creative a callback is about — the one on air or the replacement waiting. */
export const versionOf = (c, n) =>
  c.pending && c.pending.version === n ? c.pending : c.version === n ? c : null;

/* Slike's answer, recorded. Returns an error code, or null when it was taken. A rendition is what a
   player will be handed: its size and its bitrate, never anything the console made up. */
export function finishEncoding(id, version, answer = {}) {
  const c = creative(id);
  if (!c) return 'CREATIVE_UNKNOWN';
  const v = versionOf(c, Number(version));
  if (!v) return 'VERSION_UNKNOWN';
  if (!v.encoding || v.encoding.state !== 'processing') return 'NOT_ENCODING';
  const at = Date.now();
  if (answer.ok === false) {
    v.encoding = { state: 'failed', at, error: String(answer.error || 'Slike could not encode the file').slice(0, 200) };
    (c.history ||= []).push({ at, by: 'Slike', changes: [`Version ${v.version} could not be encoded — ${v.encoding.error}`] });
    return null;
  }
  const renditions = (Array.isArray(answer.renditions) ? answer.renditions : [])
    .map(r => ({ width: Number(r.width) || 0, height: Number(r.height) || 0,
      kbps: Number(r.kbps) || 0, url: String(r.url || ''), type: r.type || 'video/mp4' }))
    .filter(r => r.width && r.height && r.url);
  if (!renditions.length) return 'RENDITIONS_REQUIRED';
  // a player is handed these URLs as they are: our own path or https, never anything else (UAT P6)
  if (renditions.some(r => !safeMediaUrl(r.url))) return 'RENDITION_URL_INVALID';
  v.encoding = { state: 'done', at, renditions,
    loudness_out: answer.loudness_out != null ? Number(answer.loudness_out) : null,
    stand_in: !!answer.stand_in };
  // saving was the approval (1 Dec 2026): a new file waiting beside the one on air takes its place now
  if (v === c.pending) promotePending(c, v.version_by, `Version ${v.version} is on air — Slike finished it`);
  return null;
}
