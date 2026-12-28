import assert from 'node:assert/strict'

// Both timestamps are relative to the first walking frame. CampusWest can
// already be in range at spawn, so its request may predate the whole walk.
export function westWindow(frames,westRequestMs){
 assert.ok(Number.isFinite(westRequestMs),'Missing CampusWest.glb resource timing')
 const until=westRequestMs+1000
 assert.ok(until<=frames.at(-1).end,'Walk ended before the first second of the west request elapsed')
 const westSampleMs=Math.max(0,Math.min(1000,until))
 // Count full frame intervals that overlap the observed part of that second.
 // A fully preloaded window has no sample, not a zero-duration frame.
 const westWorst=frames.reduce((worst,frame)=>{
  if(frame.end<=westRequestMs||frame.end-frame.dt>=until)return worst
  return !worst||frame.dt>=worst.dt?frame:worst
 },null)
 return {westRequestMs,westSampleMs,westWorst}
}
