/* Quest illustrations — one flat line style everywhere (clean outlines, soft green, blue and terracotta).
   Original drawings, inline SVG, no files to load. illo(name) returns the markup. */
const I_INK = "#2F3B4C", GREEN = "#8DBA8A", GREEN_L = "#D7E8D3", BLUE = "#8EA8CC", BLUE_L = "#DDE6F2",
      TERRA = "#C96442", TERRA_L = "#F2D9CC", SAND = "#F3E7C9", PAPER = "#FFFFFF";
const IS = `stroke="${I_INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;

const ILLOS = {
  // a boy at a desk, an open book, a chart that climbs, and a small plant
  today: `
    <ellipse cx="160" cy="176" rx="140" ry="9" fill="#EEF0EA"/>
    <rect x="40" y="118" width="170" height="10" rx="3" fill="${SAND}" ${IS}/>
    <path d="M56 128v44M194 128v44" ${IS}/>
    <path d="M86 116l26-10 26 10v4H86z" fill="${PAPER}" ${IS}/><path d="M112 106v14" ${IS}/>
    <path d="M92 112h12M120 112h12" stroke="${BLUE}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="150" cy="58" r="13" fill="${TERRA_L}" ${IS}/>
    <path d="M138 52c3-9 18-11 24-2" fill="none" ${IS}/><path d="M137 53c4-2 8-3 14-2" fill="${I_INK}" ${IS}/>
    <path d="M150 71v4c-14 2-22 12-22 30v13h44v-13c0-18-8-28-22-30" fill="${BLUE_L}" ${IS}/>
    <path d="M132 96l-12 14M168 96l-8 14" ${IS}/><circle cx="146" cy="58" r="1.4" fill="${I_INK}"/><circle cx="155" cy="58" r="1.4" fill="${I_INK}"/>
    <path d="M147 64c2 1.5 4 1.5 6 0" fill="none" ${IS}/>
    <rect x="226" y="34" width="70" height="56" rx="6" fill="${PAPER}" ${IS}/>
    <path d="M236 80l14-14 10 8 20-22" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M272 52h8v8" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M250 150h26l-4 22h-18z" fill="${TERRA_L}" ${IS}/>
    <path d="M263 150c0-14 0-22 0-28M263 132c-10-2-14-10-12-16 8 0 12 8 12 16M263 126c8-3 12-10 10-16-8 1-10 9-10 16" fill="${GREEN_L}" ${IS}/>`,

  // a clipboard with three ticks and a sprig — everything done
  done: `
    <ellipse cx="160" cy="170" rx="90" ry="8" fill="#EEF0EA"/>
    <rect x="112" y="30" width="96" height="128" rx="8" fill="${PAPER}" ${IS}/>
    <rect x="138" y="22" width="44" height="16" rx="5" fill="${BLUE_L}" ${IS}/>
    ${[62, 92, 122].map((y) => `<path d="M126 ${y}l7 7 12-14" fill="none" stroke="${GREEN}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M156 ${y + 2}h38" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>`).join("")}
    <path d="M222 160c0-20 4-34 10-44M232 126c-10-6-10-16-6-22 8 4 10 12 6 22M228 142c10-4 16-12 14-20-8 2-12 10-14 20" fill="${GREEN_L}" ${IS}/>`,

  // a magnifying glass over a page with a question mark — something to look at
  review: `
    <ellipse cx="160" cy="172" rx="110" ry="8" fill="#EEF0EA"/>
    <path d="M98 30h84l24 24v108H98z" fill="${PAPER}" ${IS}/><path d="M182 30v24h24" fill="none" ${IS}/>
    <path d="M114 70h56M114 88h72M114 106h40" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="206" cy="112" r="30" fill="${BLUE_L}" fill-opacity=".7" ${IS}/>
    <path d="M228 134l26 26" stroke="${I_INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M198 104c0-6 4-10 9-10s9 4 9 9c0 6-8 7-8 13" fill="none" stroke="${TERRA}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="208" cy="124" r="2" fill="${TERRA}"/>`,

  // stacked cards of questions, the top one ticked
  bank: `
    <ellipse cx="160" cy="170" rx="120" ry="8" fill="#EEF0EA"/>
    <rect x="96" y="110" width="128" height="48" rx="6" fill="${GREEN_L}" ${IS}/>
    <rect x="88" y="78" width="128" height="44" rx="6" fill="${BLUE_L}" ${IS}/>
    <rect x="104" y="44" width="128" height="44" rx="6" fill="${PAPER}" ${IS}/>
    <path d="M118 66l6 6 10-12" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M144 62h70M144 72h46" stroke="#C9CFC6" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="248" cy="58" r="14" fill="${TERRA_L}" ${IS}/><path d="M248 51v14M241 58h14" ${IS}/>`,

  // sliders and a coin jar — settings and spending
  settings: `
    <ellipse cx="160" cy="170" rx="120" ry="8" fill="#EEF0EA"/>
    ${[56, 92, 128].map((y, i) => `<path d="M70 ${y}h120" ${IS}/><circle cx="${[96, 160, 120][i]}" cy="${y}" r="10" fill="${[GREEN_L, BLUE_L, TERRA_L][i]}" ${IS}/>`).join("")}
    <path d="M216 86h52v64a8 8 0 0 1-8 8h-36a8 8 0 0 1-8-8z" fill="${PAPER}" ${IS}/>
    <rect x="212" y="76" width="60" height="12" rx="4" fill="${BLUE_L}" ${IS}/>
    <ellipse cx="242" cy="136" rx="14" ry="5" fill="${SAND}" ${IS}/><ellipse cx="242" cy="126" rx="14" ry="5" fill="${SAND}" ${IS}/>
    <ellipse cx="242" cy="116" rx="14" ry="5" fill="${SAND}" ${IS}/>`,

  // a calendar page with a flag on the day
  countdown: `
    <ellipse cx="160" cy="170" rx="100" ry="8" fill="#EEF0EA"/>
    <rect x="96" y="40" width="128" height="118" rx="10" fill="${PAPER}" ${IS}/>
    <path d="M96 70h128" ${IS}/><rect x="96" y="40" width="128" height="30" rx="10" fill="${TERRA_L}" ${IS}/>
    <path d="M124 32v18M196 32v18" ${IS}/>
    ${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((c) => `<circle cx="${116 + c * 22}" cy="${88 + r * 18}" r="3" fill="#C9CFC6"/>`).join("")).join("")}
    <path d="M182 124v-34" ${IS}/><path d="M182 90h26l-6 8 6 8h-26" fill="${GREEN}" ${IS}/>`,
};

function illo(name, cls = "") {
  const body = ILLOS[name];
  if (!body) return "";
  return `<svg class="illoSvg ${cls}" viewBox="0 0 320 186" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
