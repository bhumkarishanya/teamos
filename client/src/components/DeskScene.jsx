import { useId } from 'react';

/** The picture on the login pages: a teammate at a desk, with tasks and messages around her. Original artwork. */
export default function DeskScene({ className }) {
  const uid = useId(); // the page can hold two copies, and a hidden one must not own the colours
  const card = (x, y, w, dot, done) => (
    <g transform={`translate(${x} ${y})`}><rect width={w} height="62" rx="11" fill="#1b2325" stroke="#33454a" /><circle cx="20" cy="22" r="7" fill={dot} />{done && <path d="m16.5 22 2.6 2.7 4.7-5.2" fill="none" stroke="#08201a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}<rect x="36" y="18" width={w - 62} height="7" rx="3.5" fill="#dbe9e8" /><rect x="14" y="40" width={w - 48} height="6" rx="3" fill="#4a5f63" /></g>
  );
  return (
    <svg viewBox="0 0 640 470" className={className} role="img" aria-label="A teammate working at a laptop, with task cards and chat messages around her">
      <defs>
        <linearGradient id={`${uid}-ds-top`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#0f1d24" /><stop offset="1" stopColor="#15252c" /></linearGradient>
        <linearGradient id={`${uid}-ds-hair`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#704734" /><stop offset="1" stopColor="#633e2a" /></linearGradient>
        <clipPath id={`${uid}-ds-clip`}><rect x="1" y="1" width="638" height="468" rx="26" /></clipPath>
      </defs>
      <g clipPath={`url(#${uid}-ds-clip)`}>
        <rect width="640" height="470" fill="#121516" /><rect width="640" height="50" fill="#090b0c" /><path d="M0 50h640" stroke="#24393d" />
        <circle cx="30" cy="25" r="7.5" fill="#fb7185" /><circle cx="55" cy="25" r="7.5" fill="#facc15" /><circle cx="80" cy="25" r="7.5" fill="#4ade80" />
        {card(28, 94, 146, '#5eead4', true)}{card(28, 188, 128, '#5aa9ff')}{card(28, 282, 146, '#fbbf24')}
        <g><path d="M476 92h118a14 14 0 0 1 14 14v36a14 14 0 0 1-14 14h-96l-20 16v-16a14 14 0 0 1-14-14v-36a14 14 0 0 1 12-14Z" fill="#1d3a5f" /><rect x="482" y="110" width="106" height="7" rx="3.5" fill="#d8eaff" /><rect x="482" y="128" width="70" height="7" rx="3.5" fill="#7fb0e6" /></g>
        <g><path d="M502 208h92a14 14 0 0 1 14 14v26a14 14 0 0 1-14 14v15l-18-15h-74a14 14 0 0 1-14-14v-26a14 14 0 0 1 14-14Z" fill="#0f5a4e" /><circle cx="522" cy="235" r="5" fill="#5eead4" /><circle cx="543" cy="235" r="5" fill="#5eead4" opacity=".7" /><circle cx="564" cy="235" r="5" fill="#5eead4" opacity=".4" /></g>
        {/* the person, facing us */}
        <path d="M265 172c0-40 20-62 50-62 9 0 16 3 21 7 26 0 41 26 41 60 0 24-2 38 6 54 8 17 14 32 12 52l-60 12h-52l-36-12c-3-22 6-36 13-52 6-16 5-34 5-59Z" fill={`url(#${uid}-ds-hair)`} />
        <path d="M206 398c8-44 18-78 34-110 8-14 22-22 50-26h64c28 6 42 14 50 32 14 32 24 64 30 104Z" fill={`url(#${uid}-ds-top)`} />
        <path d="M300 226h42v38c0 14-10 24-21 24s-21-10-21-24Z" fill="#c98a6b" />
        <path d="M280 172c4 28 16 44 22 60 8 26 5 48-2 66h-32c-8-14-8-30-2-48 6-22 4-48 14-78Z" fill={`url(#${uid}-ds-hair)`} />
        <path d="M282 170c0-34 16-50 39-50s39 16 39 50c0 36-17 66-39 66s-39-30-39-66Z" fill="#e6a885" />
        <path d="M278 180c-2-42 14-68 46-68 28 0 44 22 41 64-14-6-24-18-30-36-12 20-30 30-52 34-2 1-4 3-5 6Z" fill={`url(#${uid}-ds-hair)`} />
        <path d="M296 176q8-5 15 0M331 176q8-5 15 0" stroke="#33232b" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="304" cy="186" r="3.4" fill="#2b1d25" /><circle cx="338" cy="186" r="3.4" fill="#2b1d25" /><path d="M321 188l-3 12h6" stroke="#b97a5d" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M309 211q12 10 24 0" stroke="#8f3f42" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M271 180c-6-78 106-78 100 0" stroke="#dcebea" strokeWidth="6" fill="none" strokeLinecap="round" /><rect x="263" y="172" width="16" height="32" rx="8" fill="#5eead4" /><rect x="363" y="172" width="16" height="32" rx="8" fill="#5eead4" />
        <path d="M248 326c-4 28-6 46-4 72M394 326c4 28 6 46 4 72" stroke="#0c171c" strokeWidth="3" fill="none" strokeLinecap="round" />
        {/* laptop, seen from behind */}
        <rect x="232" y="298" width="178" height="112" rx="11" fill="#8f9da1" /><rect x="238" y="304" width="166" height="100" rx="7" fill="#aab7ba" /><path d="M306 344h30M321 344v13" stroke="#5d6d71" strokeWidth="6" strokeLinecap="round" /><circle cx="321" cy="367" r="4" fill="#5d6d71" />
        <ellipse cx="226" cy="402" rx="19" ry="12" fill="#e6a885" /><ellipse cx="416" cy="402" rx="19" ry="12" fill="#e6a885" />
        {/* desk, mug and plant */}
        <rect x="60" y="410" width="520" height="12" rx="6" fill="#b08d57" /><path d="M96 422v48M544 422v48" stroke="#7a6039" strokeWidth="9" />
        <path d="M148 376h36v24a10 10 0 0 1-10 10h-16a10 10 0 0 1-10-10Z" fill="#a78bfa" /><path d="M184 382h7a8 8 0 0 1 0 17h-7" stroke="#a78bfa" strokeWidth="5" fill="none" />
        <path d="M506 372c-32-6-36-34-32-52 22 4 34 22 34 48ZM510 370c-8-32 4-56 18-68 14 18 10 48-10 68ZM514 372c4-24 20-38 42-38 0 22-16 38-40 40Z" fill="#12b89a" /><path d="M488 370h48l-6 34a7 7 0 0 1-7 6h-22a7 7 0 0 1-7-6Z" fill="#dcebea" />
      </g>
      <rect x="1" y="1" width="638" height="468" rx="26" fill="none" stroke="#2b5058" strokeWidth="2" />
    </svg>
  );
}
