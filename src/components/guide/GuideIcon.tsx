/** The guides' header icons: chevrons apart to unfold, together to fold, a crosshair, struck through when off, and a reset arrow. */
const ICONS = {
  expand: "M7 9l5-5 5 5M7 15l5 5 5-5",
  collapse: "M7 4l5 5 5-5M7 20l5-5 5 5",
  follow: "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6",
  unfollow: "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6M4 4l16 16",
  reset: "M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4",
};

/** A header icon, by name: an outline drawing, sized to the text. */
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="1.4em" height="1.4em" aria-hidden="true">
    <path
      d={ICONS[name]}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
