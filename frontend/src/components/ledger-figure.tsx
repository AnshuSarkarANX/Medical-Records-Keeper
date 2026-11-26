export function LedgerFigure() {
  return (
    <div className="portfolio-figure">
      <svg viewBox="0 0 520 640" role="img" aria-label="An open medical ledger with a prescription and a consent seal">
        <rect x="0" y="0" width="520" height="640" fill="#FFFDF8" />
        <rect className="ink-draw" x="28" y="28" width="464" height="584" fill="none" stroke="#CBC5B8" strokeWidth="1" />
        <line className="ink-draw" x1="28" y1="92" x2="492" y2="92" stroke="#1E2422" strokeWidth="2" />

        <text x="52" y="66" fill="#6D6A61" fontFamily="DM Mono, monospace" fontSize="13" letterSpacing="3">
          MEDICAL RECORD KEEPER
        </text>
        <text x="468" y="66" textAnchor="end" fill="#6D6A61" fontFamily="DM Mono, monospace" fontSize="13">
          № 001
        </text>

        <text x="52" y="170" fill="#1E2422" fontFamily="Georgia, serif" fontSize="86">
          ℞
        </text>
        <line className="ink-draw" x1="150" y1="148" x2="440" y2="148" stroke="#8F887A" strokeWidth="1" />
        <line className="ink-draw" x1="150" y1="176" x2="392" y2="176" stroke="#CBC5B8" strokeWidth="1" />
        <line className="ink-draw" x1="150" y1="204" x2="420" y2="204" stroke="#CBC5B8" strokeWidth="1" />

        {[248, 292, 336, 380, 424].map((y) => (
          <g key={y}>
            <line className="ink-draw" x1="52" y1={y} x2="468" y2={y} stroke="#CBC5B8" strokeWidth="1" />
            <line className="ink-draw" x1="72" y1={y + 16} x2="168" y2={y + 16} stroke="#8F887A" strokeWidth="3" />
            <line className="ink-draw" x1="230" y1={y + 16} x2="360" y2={y + 16} stroke="#CBC5B8" strokeWidth="3" />
          </g>
        ))}

        <circle cx="392" cy="500" r="58" fill="none" stroke="#4F6B52" strokeWidth="1.5" className="portfolio-seal-line" />
        <circle cx="392" cy="500" r="48" fill="none" stroke="#4F6B52" strokeWidth="0.75" />
        <text x="392" y="496" textAnchor="middle" fill="#4F6B52" fontFamily="DM Mono, monospace" fontSize="11" letterSpacing="2">
          CONSENT
        </text>
        <text x="392" y="516" textAnchor="middle" fill="#4F6B52" fontFamily="DM Mono, monospace" fontSize="11">
          GRANTED
        </text>

        <line className="ink-draw" x1="52" y1="584" x2="240" y2="584" stroke="#1E2422" strokeWidth="1" />
        <text x="52" y="604" fill="#6D6A61" fontFamily="DM Mono, monospace" fontSize="11">
          KEPT IN ONE PLACE
        </text>
      </svg>
    </div>
  );
}
