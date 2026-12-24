import React from "react";
import { TAGLINE } from "./urduPaths";
const ink = "#15332D", green = "#006B51", deep = "#004A39", yellow = "#FFC629", red = "#D62839", blue = "#1B6FB5", white = "#FFFFFF";

/** The front of a decorated Karachi minibus, crown and all. */
export function Mark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M22 30 L22 14 L34 22 L50 6 L66 22 L78 14 L78 30Z" fill={red} />
      <circle cx="50" cy="21" r="5" fill={white} />
      <rect x="14" y="28" width="72" height="60" rx="11" fill={green} />
      <path d="M22 37h25v20H22zM53 37h25v20H53z" fill={white} />
      <path d="M14 63h72v7H14z" fill={yellow} />
      <circle cx="28" cy="79" r="5.5" fill={white} /><circle cx="72" cy="79" r="5.5" fill={white} />
      <rect x="40" y="75" width="20" height="8" rx="2" fill={yellow} />
      <rect x="20" y="88" width="13" height="8" rx="2" fill={ink} /><rect x="67" y="88" width="13" height="8" rx="2" fill={ink} />
    </svg>
  );
}

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 372)`}>
      <circle r="50" fill={ink} />
      <g className="wheel">
        <circle r="31" fill={yellow} />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M0 0 L-7 -17 L0 -28 L7 -17Z" fill={a % 90 ? blue : red} transform={`rotate(${a})`} />
        ))}
        <circle r="8" fill={white} />
      </g>
    </g>
  );
}

/** A Karachi minibus from the side. `board` is painted on the sign on its roof. */
export function Bus({ board }: { board: string }) {
  const text = board.length > 18 ? board.slice(0, 17).trimEnd() + "…" : board;
  return (
    <svg className="bus" viewBox="0 0 960 430" role="img" aria-label={`A decorated Karachi minibus with ${board} on its sign`}>
      <defs>
        <pattern id="patti" width="44" height="26" patternUnits="userSpaceOnUse">
          <rect width="44" height="26" fill={yellow} />
          <path d="M0 13 L11 0 L22 13 L11 26Z" fill={red} /><path d="M22 13 L33 0 L44 13 L33 26Z" fill={blue} />
          <path d="M6 13 L11 7 L16 13 L11 19Z M28 13 L33 7 L38 13 L33 19Z" fill={white} />
        </pattern>
        <pattern id="scallop" width="32" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 0h32a16 20 0 0 1-32 0" fill={red} /><circle cx="16" cy="8" r="4.5" fill={yellow} />
        </pattern>
      </defs>
      {/* roof rack */}
      <path d="M70 92V62H640V92M130 62V92M190 62V92M250 62V92M590 62V92" fill="none" stroke={ink} strokeWidth="7" strokeLinejoin="round" />
      {/* destination board */}
      <rect x="236" y="4" width="400" height="80" rx="9" fill={ink} />
      <rect x="244" y="12" width="384" height="64" rx="5" fill="none" stroke={yellow} strokeWidth="3" />
      <text className="board" x="436" y="60" textAnchor="middle" fill={yellow} fontSize="46" {...(text.length > 13 ? { textLength: 360, lengthAdjust: "spacingAndGlyphs" as const } : {})}>{text}</text>
      {/* crown over the cab */}
      <path d="M690 96 L690 44 L722 64 L748 22 L778 54 L812 8 L838 56 L866 40 L872 96Z" fill={red} />
      <path d="M690 96 L690 80 H872 V96Z" fill={ink} />
      <circle cx="812" cy="58" r="11" fill={white} /><circle cx="748" cy="62" r="8" fill={white} />
      {/* body */}
      <path d="M58 92H850C876 92 890 104 896 128L922 232C925 244 926 252 926 264V356H40V112C40 100 46 92 58 92Z" fill={green} />
      <path d="M40 330H926V356H40Z" fill={deep} />
      {/* windows */}
      {[70, 180, 290, 400, 510].map((x) => <rect key={x} x={x} y="116" width="96" height="86" rx="8" fill={ink} />)}
      {/* passengers */}
      <g fill="#C98F62"><circle cx="118" cy="168" r="17" /><circle cx="340" cy="164" r="17" /><circle cx="556" cy="168" r="17" /></g>
      <path d="M92 202a26 20 0 0 1 52 0Z" fill={blue} /><path d="M314 202a26 22 0 0 1 52 0Z" fill={white} /><path d="M530 202a26 20 0 0 1 52 0Z" fill={yellow} />
      <path d="M322 160a18 19 0 0 1 36 0l-3-3h-30Z" fill={red} />
      {[70, 180, 290, 400, 510].map((x) => <path key={x} d={`M${x} 124a8 8 0 0 1 8-8h80a8 8 0 0 1 8 8v6h-96Z`} fill={red} />)}
      {/* doorway */}
      <path d="M640 112h92v232h-92Z" fill={ink} /><path d="M732 112h9v232h-9Z" fill={yellow} />
      <path d="M640 296h92v12h-92ZM640 332h92v12h-92Z" fill={yellow} />
      {/* cab */}
      <path d="M762 116H846C860 116 868 122 872 136L890 206H762Z" fill={white} />
      <circle cx="812" cy="170" r="17" fill="#C98F62" /><path d="M782 206a30 22 0 0 1 60 0Z" fill={deep} />
      {/* tape and tagline panel */}
      <path d="M40 212H640V238H40ZM741 212H916L922 238H741Z" fill="url(#patti)" />
      <rect x="196" y="248" width="428" height="74" rx="8" fill={red} />
      <svg x="212" y="250" width="396" height="70" viewBox={TAGLINE.viewBox}><path d={TAGLINE.d} fill={white} /></svg>
      {/* skirt, lamps, bumper */}
      <path d="M40 330H926V352H40Z" fill="url(#scallop)" />
      <rect x="898" y="270" width="28" height="34" rx="8" fill={yellow} /><rect x="40" y="272" width="14" height="38" rx="4" fill={red} />
      <rect x="904" y="348" width="42" height="14" rx="5" fill={ink} /><rect x="22" y="348" width="42" height="14" rx="5" fill={ink} />
      <path d="M88 358a62 62 0 0 1 124 0ZM748 358a62 62 0 0 1 124 0Z" fill={deep} />
      <Wheel x={150} /><Wheel x={810} />
    </svg>
  );
}

/** Karachi from the port to Clifton: cranes, Empress Market, HBL Plaza, Mazar-e-Quaid, Teen Talwar. */
export function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 1800 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g fill="currentColor">
        {/* port cranes */}
        <path d="M40 300V120H52V160H128V120H140V300H128V175H52V300ZM30 108H230V120H30ZM84 60H94V108H84ZM90 60L225 108H212L90 70Z" />
        <path d="M250 300V170H262V200H318V170H330V300H318V214H262V300ZM242 160H400V170H242ZM284 122H292V160H284ZM290 122L395 160H384L290 131Z" />
        <path d="M420 300V230H500V205H560V250H600V300Z" />
        {/* Empress Market */}
        <path d="M610 300V228H640V210H650V228H700V120H708V104H712L730 62L748 104H752V120H760V228H810V210H820V228H850V300Z" />
        {/* HBL Plaza and neighbours */}
        <path d="M880 300V190H930V300ZM950 300V40C950 32 1010 32 1010 40V300ZM1026 300V150H1076V300Z" />
        {/* Mazar-e-Quaid */}
        <path fillRule="evenodd" d="M1130 300V284H1160L1176 176H1190C1190 118 1222 92 1260 84V66H1264V84C1302 92 1334 118 1334 176H1348L1364 284H1394V300ZM1236 284V226C1236 206 1262 194 1262 194C1262 194 1288 206 1288 226V284Z" />
        <path d="M1420 300V236H1500V300Z" />
        {/* Teen Talwar */}
        <path d="M1560 300L1566 130C1568 104 1580 84 1592 72C1590 100 1592 110 1590 136L1584 300ZM1610 300L1616 90C1618 62 1630 40 1642 28C1640 58 1642 70 1640 96L1634 300ZM1660 300L1666 130C1668 104 1680 84 1692 72C1690 100 1692 110 1690 136L1684 300Z" />
        <path d="M1720 300V252H1800V300Z" />
      </g>
    </svg>
  );
}

export function Tagline({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox={TAGLINE.viewBox} role="img" aria-label="منزل بولو، راستہ ہم بتائیں گے">
      <path d={TAGLINE.d} fill="currentColor" />
    </svg>
  );
}
