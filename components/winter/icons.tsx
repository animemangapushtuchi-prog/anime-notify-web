const paths = {
  "grid": "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "cal": "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4M16 3v4M3 11h18M8 15h1M13 15h1",
  "tv": "M5 4h14q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V7q0-3 3-3M10 8.5l5 3-5 3z",
  "search": "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  "save": "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  "down": "M5 9l7 7 7-7",
  "prev": "M20 12H4l7-7M4 12l7 7",
  "compare": "M3 7h17l-4.5-4.5M21 17H4l4.5 4.5",
  "included": "M4 12l5 5 11-11",
  "unknown": "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2",
  "rental": "M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4zM15.5 7v1M15.5 11.5v1M15.5 16v1",
  "free": "M4 10h16v11H4zM2 6h20v4H2zM12 6v15M12 6Q4 6 7 2Q9 0 12 6Q15 0 17 2Q20 6 12 6",
  "absent": "M6 12h12",
  "x": "M5 5l14 14M5 19L19 5",
  "sort": "M8 20V4L4 8M16 4v16l4-4",
  "check": "M4 12l5 5 11-11",
  "arrow": "M6 18L18 6H7M18 6v11",
  "channel": "M2 6h20v4a2 2 0 0 0 0 4v4H2v-4a2 2 0 0 0 0-4zM15.5 7v1M15.5 11.5v1M15.5 16v1",
  "info": "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 7.7v.15",
  "next": "M9 5l7 7-7 7",
  "back": "M15 5l-7 7 7 7",
  "filter": "M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0"
};

export function Icon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>;
}
