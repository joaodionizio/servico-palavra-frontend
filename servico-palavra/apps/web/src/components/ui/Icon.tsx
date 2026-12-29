import type { SVGProps } from "react";

const paths = {
  home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></>,
  library: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="m10 8 6 4-6 4z" /></>,
  book: <path d="M12 7v14M12 7C9 4 6 3 2 4v14c4-1 7 0 10 3 3-3 6-4 10-3V4c-4-1-7 0-10 3Z" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18m-14 4h2m4 0h3m-9 3h2" /></>,
  heart: <path d="M20.8 8.5c0 4.5-8.8 11-8.8 11s-8.8-6.5-8.8-11a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
  menu: <><path d="M3 6h18M3 12h18M3 18h18" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  down: <path d="m6 9 6 6 6-6" />,
  right: <path d="m9 18 6-6-6-6" />,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  play: <path d="m8 5 11 7-11 7z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" /></>,
  moon: <path d="M20 15.5A9 9 0 0 1 8.5 4a9 9 0 1 0 11.5 11.5Z" />,
  logout: <><path d="M10 4H5v16h5m5-13 5 5-5 5m5-5H9" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m10 3-1 3-3 1-3 3v4l3 2 3 1 1 4h4l1-4 3-1 3-2v-4l-3-3-3-1-1-3z" /></>,
  flame: <path d="M12 2c1 5 7 8 7 13a7 7 0 0 1-14 0c0-4 3-7 5-9 0 3 1 4 2 5 2-3 2-6 0-9Z" />,
  document: <><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h7" /></>,
  audio: <><path d="M3 13v-2a9 9 0 0 1 18 0v2" /><rect x="3" y="12" width="4" height="8" rx="2" /><rect x="17" y="12" width="4" height="8" rx="2" /></>,
  admin: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 9h18M8 14h3m3 0h3" /></>
};

export type IconName = keyof typeof paths;

export function Icon({ name, filled = false, ...props }: SVGProps<SVGSVGElement> & { name: IconName; filled?: boolean }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>{paths[name]}</svg>;
}
