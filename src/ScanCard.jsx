import React, { useEffect, useState } from 'react';

// What a seller sees while their photo is read: one card that fits a phone screen, so the progress bar is never below the fold. The work reports
// no real percentage, so the bar fills quickly and then slows down, and the line under it names roughly what is happening by the time passed.
export const SCAN_STEPS = [[0, 'Uploading your photo'], [4, 'Looking at your item'], [11, 'Writing the title and description'], [20, 'Cleaning up the background'], [32, 'Almost there']];
export const scanStep = seconds => SCAN_STEPS.reduce((label, [from, text]) => seconds >= from ? text : label, SCAN_STEPS[0][1]);

export function ScanCard() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <div className="scan-card" role="status">
    <img src="/brand/king-credion-listing-photo-scan-v1-480.webp" srcSet="/brand/king-credion-listing-photo-scan-v1-240.webp 240w, /brand/king-credion-listing-photo-scan-v1-480.webp 480w" sizes="200px" width="480" height="480" alt=""/>
    <strong>King Credion is scanning your item</strong>
    <div className="scan-bar" aria-hidden="true"><span/></div>
    <p>{scanStep(seconds)}…</p>
  </div>;
}
