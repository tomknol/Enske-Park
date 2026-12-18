import "./kode-works-credit.css";

export function KodeWorksCredit() {
  return (
    <a
      className="cw-credit"
      href="https://kode-works.vercel.app/"
      lang="en"
      translate="no"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="developed by Kode Works (opens in a new tab)"
    >
      <span className="cw-byline">developed by</span>{" "}
      <span className="cw-name">
        <svg width="16" height="11" viewBox="0 0 192 132" fill="currentColor" aria-hidden="true">
          <g><path d="M0 132 71 0h38L36 132Z" /></g>
          <g><path d="M56 132 88 76 151 0h41L91 132Z" /></g>
          <g><path d="m123 109 21-25 38 48h-43Z" /></g>
        </svg>
        Kode Works
      </span>
    </a>
  );
}
