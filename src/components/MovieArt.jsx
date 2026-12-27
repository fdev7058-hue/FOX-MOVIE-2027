const STARS = [
  [22, 34, 1.2], [64, 78, 0.9], [104, 28, 1.4], [142, 62, 0.8], [184, 38, 1.1],
  [232, 72, 1.3], [274, 32, 0.9], [262, 112, 1.2], [48, 124, 1.1], [118, 104, 0.8], [88, 42, 0.7],
];

const RAIN = Array.from({ length: 26 }, (_, i) => {
  const x = 8 + ((i * 37) % 310);
  const y = 10 + ((i * 53) % 350);
  return [x, y];
});

const MATRIX_COLS = [
  [16, 28, '0110', 0.45], [42, 66, '101', 0.75], [66, 18, '01001', 0.35], [90, 48, '110', 0.6],
  [114, 84, '0010', 0.7], [138, 32, '10110', 0.4], [162, 96, '011', 0.65], [186, 22, '1001', 0.5],
  [210, 72, '11010', 0.7], [234, 40, '001', 0.45], [258, 88, '1010', 0.6], [280, 30, '011', 0.35],
  [28, 220, '1001', 0.55], [76, 248, '0110', 0.7], [126, 206, '101', 0.5], [176, 260, '11001', 0.65],
  [226, 230, '0010', 0.5], [272, 274, '101', 0.6], [54, 352, '011', 0.5], [104, 394, '1001', 0.48],
  [202, 358, '110', 0.55], [254, 404, '0010', 0.45],
];

const KALEIDO_COLORS = ['var(--accent)', 'var(--bg3)', '#fde68a', 'var(--bg2)', '#a78bfa', '#fb7185'];

function polar(cx, cy, r, degrees) {
  const rad = (degrees * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function Stars({ opacity = 0.65 }) {
  return (
    <g fill="var(--ink)" opacity={opacity}>
      {STARS.map(([x, y, r], index) => (
        <circle key={index} cx={x} cy={y} r={r} />
      ))}
    </g>
  );
}

function Artwork({ type }) {
  switch (type) {
    case 'dunes':
      return (
        <g>
          <Stars opacity={0.55} />
          <circle cx="218" cy="118" r="58" fill="var(--accent)" opacity="0.9" />
          <circle cx="218" cy="118" r="84" fill="none" stroke="var(--accent)" strokeOpacity="0.28" />
          <path d="M0 244 C62 206 118 234 170 258 C226 286 268 232 300 244 L300 450 0 450Z" fill="var(--bg1)" opacity="0.86" />
          <path d="M0 308 C72 262 150 314 220 298 C258 290 282 274 300 278 L300 450 0 450Z" fill="var(--bg3)" opacity="0.42" />
          <path d="M0 368 C84 330 176 376 300 340 L300 450 0 450Z" fill="var(--bg1)" opacity="0.92" />
          <path d="M28 210 C66 194 102 192 136 188" fill="none" stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="1.3" />
          <path d="M196 386 C226 374 258 372 286 362" fill="none" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="2" />
          <circle cx="150" cy="420" r="4" fill="var(--bg1)" />
        </g>
      );
    case 'burst':
      return (
        <g>
          {Array.from({ length: 20 }, (_, i) => {
            const a = (i * 18 * Math.PI) / 180;
            const inner = 54;
            const outer = i % 2 ? 138 : 178;
            return (
              <line
                key={i}
                x1={150 + Math.cos(a) * inner}
                y1={150 + Math.sin(a) * inner}
                x2={150 + Math.cos(a) * outer}
                y2={150 + Math.sin(a) * outer}
                stroke="var(--accent)"
                strokeWidth={i % 2 ? 1.5 : 2.5}
                opacity={i % 2 ? 0.35 : 0.65}
              />
            );
          })}
          <circle cx="150" cy="150" r="92" fill="none" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="2" />
          <circle cx="150" cy="150" r="120" fill="none" stroke="var(--accent)" strokeOpacity="0.16" strokeWidth="1.5" />
          <circle cx="150" cy="150" r="52" fill="var(--bg1)" stroke="var(--accent)" strokeWidth="2.5" />
          <circle cx="150" cy="150" r="22" fill="var(--accent)" opacity="0.85" />
          <circle cx="142" cy="142" r="7" fill="var(--bg1)" opacity="0.28" />
          <path d="M0 398 Q150 320 300 398 L300 450 0 450Z" fill="var(--bg1)" opacity="0.92" />
          <path d="M28 360 Q92 300 150 356 T272 356" fill="none" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="2" />
          <Stars opacity={0.4} />
        </g>
      );
    case 'gotham': {
      const buildings = [
        [8, 178, 34, 272], [50, 230, 28, 220], [86, 150, 40, 300], [134, 262, 30, 188],
        [172, 198, 34, 252], [214, 246, 26, 204], [248, 180, 44, 270],
      ];
      return (
        <g>
          <path d="M20 0 L56 186 L8 248Z" fill="var(--accent)" opacity="0.12" />
          <Stars opacity={0.5} />
          <circle cx="226" cy="92" r="34" fill="var(--accent)" opacity="0.9" />
          <circle cx="212" cy="82" r="31" fill="var(--bg2)" />
          <circle cx="226" cy="92" r="48" fill="none" stroke="var(--accent)" strokeOpacity="0.28" />
          {buildings.map(([x, y, w, h], i) => (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} fill="var(--bg1)" opacity="0.95" />
              <path d={`M${x + 6} ${y + 18} V${y + h - 30}`} stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="4" strokeDasharray="3 16" strokeLinecap="round" />
              <path d={`M${x + w - 10} ${y + 26} V${y + h - 60}`} stroke="var(--ink)" strokeOpacity="0.25" strokeWidth="3" strokeDasharray="3 20" strokeLinecap="round" />
            </g>
          ))}
          <rect x="0" y="400" width="300" height="50" fill="var(--bg1)" />
          <path d="M64 392 C112 372 188 372 236 392" fill="none" stroke="var(--accent)" strokeOpacity="0.3" strokeWidth="2" />
          <ellipse cx="150" cy="398" rx="44" ry="6" fill="var(--accent)" opacity="0.18" />
        </g>
      );
    }
    case 'stars':
      return (
        <g>
          <Stars opacity={0.85} />
          <circle cx="212" cy="124" r="44" fill="var(--bg2)" stroke="var(--bg3)" strokeWidth="2" />
          <path d="M180 116 C200 134 224 138 248 126" fill="none" stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="4" />
          <circle cx="198" cy="112" r="9" fill="var(--ink)" opacity="0.16" />
          <ellipse cx="212" cy="124" rx="80" ry="18" fill="none" stroke="var(--accent)" strokeWidth="2.2" transform="rotate(-18 212 124)" />
          <ellipse cx="212" cy="124" rx="94" ry="25" fill="none" stroke="var(--accent)" strokeOpacity="0.3" transform="rotate(-18 212 124)" />
          <path d="M0 384 Q78 342 152 372 T300 354 L300 450 0 450Z" fill="var(--bg1)" opacity="0.95" />
          <path d="M0 366 Q82 322 158 356 T300 336" fill="none" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="2.4" />
          <g transform="translate(132 392)" fill="var(--bg1)" stroke="var(--ink)" strokeOpacity="0.55" strokeWidth="1.5">
            <circle cx="18" cy="16" r="13" />
            <path d="M6 40 C6 28 30 28 30 40V62H6Z" />
            <path d="M31 42 L48 54" fill="none" strokeLinecap="round" />
          </g>
        </g>
      );
    case 'dream':
      return (
        <g>
          <g stroke="var(--ink)" strokeOpacity="0.22" fill="none" strokeWidth="1">
            {[-150, -90, -45, 0, 45, 90, 150].map((dx) => (
              <line key={dx} x1="150" y1="196" x2={150 + dx} y2="450" />
            ))}
            {[224, 262, 310, 368, 430].map((y) => (
              <line key={y} x1="0" y1={y} x2="300" y2={y} />
            ))}
          </g>
          <rect x="30" y="92" width="54" height="218" fill="var(--bg2)" opacity="0.9" stroke="var(--accent)" strokeOpacity="0.3" transform="skewY(-7)" />
          <rect x="216" y="82" width="54" height="230" fill="var(--bg3)" opacity="0.28" stroke="var(--accent)" strokeOpacity="0.3" transform="skewY(7)" />
          <rect x="94" y="128" width="112" height="166" rx="3" fill="var(--bg1)" opacity="0.92" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1.5" />
          <rect x="108" y="146" width="84" height="130" fill="none" stroke="var(--accent)" strokeOpacity="0.3" />
          <circle cx="150" cy="212" r="34" fill="none" stroke="var(--accent)" strokeWidth="3" />
          <circle cx="150" cy="212" r="16" fill="none" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="2" />
          <path d="M150 152 V272 M96 212 H204" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="1.5" />
          <path d="M0 386 Q90 352 170 384 T300 372 L300 450 0 450Z" fill="var(--bg1)" opacity="0.94" />
        </g>
      );
    case 'neon':
      return (
        <g>
          <circle cx="146" cy="140" r="78" fill="var(--bg3)" opacity="0.5" />
          <path d="M28 292 L92 226 L140 268 L196 194 L266 292Z" fill="var(--bg1)" opacity="0.7" />
          {[70, 104, 146, 190, 236].map((y, i) => (
            <line key={y} x1="10" y1={y} x2={290 - i * 12} y2={y} stroke="var(--accent)" strokeOpacity={0.14 + i * 0.04} strokeWidth="1.4" />
          ))}
          {[40, 160, 218, 244].map((h, i) => (
            <rect key={i} x={220 - i * 52} y={300 - h} width={24 + i * 4} height={h} fill="var(--bg1)" opacity="0.92" />
          ))}
          <rect x="148" y="150" width="10" height="280" fill="var(--bg1)" />
          <rect x="178" y="196" width="12" height="234" fill="var(--bg1)" />
          <line x1="176" y1="150" x2="176" y2="310" stroke="var(--accent)" strokeOpacity="0.2" strokeWidth="12" />
          <line x1="176" y1="150" x2="176" y2="310" stroke="var(--accent)" strokeWidth="3" />
          <circle cx="176" cy="150" r="6" fill="var(--accent)" />
          <path d="M0 396 H300" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M0 410 H300" stroke="var(--accent)" strokeOpacity="0.20" strokeWidth="6" />
          <circle cx="176" cy="406" r="16" fill="var(--bg1)" opacity="0.8" />
          <path d="M162 408 C162 390 190 390 190 408" fill="none" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="1.5" />
        </g>
      );
    case 'desert':
      return (
        <g>
          <circle cx="150" cy="166" r="88" fill="var(--accent)" opacity="0.88" />
          <circle cx="150" cy="166" r="112" fill="none" stroke="var(--accent)" strokeOpacity="0.22" />
          <path d="M0 300 C58 260 114 300 176 292 C228 286 268 258 300 268 L300 450 0 450Z" fill="var(--bg1)" opacity="0.9" />
          <path d="M128 450 L144 272 L158 272 L196 450Z" fill="var(--bg1)" opacity="0.94" />
          <path d="M138 450 L148 292" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="14 12" />
          <g transform="translate(58 334)">
            <rect x="8" y="18" width="54" height="18" rx="4" fill="var(--bg1)" />
            <path d="M18 18 L28 4 H47 L56 18Z" fill="var(--bg1)" />
            <circle cx="20" cy="38" r="12" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="2" />
            <circle cx="52" cy="38" r="12" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="2" />
          </g>
          <path d="M210 84 L224 112 H210 L226 146" fill="none" stroke="var(--ink)" strokeWidth="3" strokeOpacity="0.8" strokeLinejoin="round" />
          <path d="M0 374 C70 348 134 386 204 362 C242 350 272 354 300 360 L300 450 0 450Z" fill="var(--bg1)" opacity="0.82" />
        </g>
      );
    case 'matrix':
      return (
        <g>
          <g fontFamily="'Courier New', monospace" fontWeight="700" fill="var(--accent)">
            {MATRIX_COLS.map(([x, y, text, opacity], i) => (
              <text key={i} x={x} y={y} fontSize="13" opacity={opacity} letterSpacing="1.5">
                {text}
              </text>
            ))}
          </g>
          <line x1="116" y1="0" x2="116" y2="450" stroke="var(--accent)" strokeOpacity="0.18" strokeWidth="10" />
          <circle cx="150" cy="218" r="52" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2.5" strokeDasharray="4 6" />
          <circle cx="150" cy="218" r="92" fill="none" stroke="var(--accent)" strokeOpacity="0.22" strokeWidth="1.5" />
          <circle cx="150" cy="222" r="20" fill="var(--bg1)" />
          <path d="M106 300 C110 264 190 264 194 300 L208 374 H92Z" fill="var(--bg1)" />
          <path d="M118 300 C126 278 174 278 182 300" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <g stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1.5" fill="none">
            <path d="M86 310 C54 300 40 276 48 250" />
            <path d="M214 310 C246 300 260 276 252 250" />
          </g>
          <path d="M0 420 H300" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="2" />
        </g>
      );
    case 'vines':
      return (
        <g>
          <circle cx="150" cy="216" r="94" fill="var(--accent)" opacity="0.17" />
          <rect x="76" y="106" width="148" height="232" fill="var(--bg1)" opacity="0.9" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <rect x="148" y="106" width="4" height="232" fill="var(--accent)" opacity="0.35" />
          <rect x="86" y="116" width="128" height="212" fill="none" stroke="var(--ink)" strokeOpacity="0.14" />
          {[
            [40, 40, 92], [258, 30, 88], [58, 84, 128], [246, 110, 118], [32, 190, 180], [272, 210, 170],
          ].map(([x, y, len], i) => (
            <g key={i}>
              <path d={`M${x} ${y} q${i % 2 ? 18 : -18} ${len / 2} ${i % 2 ? -6 : 8} ${len}`} fill="none" stroke="var(--bg3)" strokeOpacity="0.65" strokeWidth="2.5" />
              <ellipse cx={x + (i % 2 ? 12 : -10)} cy={y + len * 0.45} rx="10" ry="5" fill="var(--bg3)" opacity="0.6" transform={`rotate(${i % 2 ? 32 : -28} ${x} ${y + len * 0.45})`} />
              <ellipse cx={x + (i % 2 ? -10 : 10)} cy={y + len * 0.8} rx="9" ry="4.5" fill="var(--accent)" opacity="0.55" transform={`rotate(${i % 2 ? -26 : 24} ${x} ${y + len * 0.8})`} />
            </g>
          ))}
          <path d="M0 372 H76 M224 372 H300 M0 398 H300" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="2" />
          <circle cx="126" cy="326" r="3" fill="var(--accent)" opacity="0.8" />
          <circle cx="176" cy="326" r="3" fill="var(--accent)" opacity="0.8" />
        </g>
      );
    case 'comic':
      return (
        <g>
          <path d="M0 0 L300 300 L0 300Z" fill="var(--bg3)" opacity="0.26" />
          <path d="M300 0 L0 300 L300 300Z" fill="var(--accent)" opacity="0.16" />
          {[54, 88, 122, 156, 190].map((y) => (
            <path key={y} d={`M8 ${y} H292`} stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="5" strokeDasharray="1 15" strokeLinecap="round" />
          ))}
          <polygon points="150,76 196,140 272,138 222,198 260,266 188,246 150,308 112,246 40,266 78,198 28,138 104,140" fill="var(--accent)" opacity="0.72" stroke="var(--bg1)" strokeWidth="5" strokeLinejoin="round" />
          <ellipse cx="122" cy="184" rx="34" ry="24" fill="var(--bg1)" stroke="var(--ink)" strokeWidth="6" transform="rotate(-10 122 184)" />
          <ellipse cx="182" cy="176" rx="34" ry="24" fill="var(--bg1)" stroke="var(--ink)" strokeWidth="6" transform="rotate(10 182 176)" />
          <path d="M150 212 C140 240 142 270 150 296 C158 270 160 240 150 212Z" fill="var(--bg1)" />
          <g stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="1.4" fill="none">
            <path d="M0 60 L74 0 M0 100 L122 0 M300 60 L226 0 M300 100 L178 0" />
            <path d="M30 0 V58 M62 0 V122 M244 0 V58 M210 0 V122" />
          </g>
        </g>
      );
    case 'twilight':
      return (
        <g>
          <Stars opacity={0.7} />
          <circle cx="204" cy="112" r="38" fill="var(--accent)" opacity="0.9" />
          <circle cx="218" cy="104" r="34" fill="var(--bg2)" opacity="0.65" />
          <path d="M0 0 L120 0 L0 300Z" fill="var(--ink)" opacity="0.08" />
          <path d="M0 330 C56 290 118 296 174 326 C222 350 264 332 300 310 L300 450 0 450Z" fill="var(--bg1)" opacity="0.95" />
          <g fill="var(--bg1)">
            <circle cx="156" cy="266" r="14" />
            <path d="M140 282 C132 306 142 332 150 348 H170 C172 326 174 298 172 280Z" />
            <path d="M142 290 C124 278 112 258 112 244 C126 252 138 264 148 278Z" />
            <circle cx="190" cy="276" r="13" />
            <path d="M178 294 C172 314 164 332 154 348 H182 C188 326 196 304 198 292Z" />
            <path d="M196 292 C214 282 224 266 230 250 C236 274 224 300 204 316Z" />
          </g>
          <path d="M232 236 C232 226 242 226 242 236" fill="none" stroke="var(--accent)" strokeWidth="3" />
          <g transform="translate(0 380)">
            {Array.from({ length: 10 }, (_, i) => (
              <rect key={i} x={i * 30} y="0" width="28" height="70" fill={i % 2 ? 'var(--bg1)' : 'var(--ink)'} opacity={i % 2 ? 0.9 : 0.75} />
            ))}
            <rect x="0" y="0" width="300" height="8" fill="var(--accent)" opacity="0.7" />
          </g>
        </g>
      );
    case 'drum':
      return (
        <g>
          <circle cx="104" cy="114" r="68" fill="var(--bg3)" opacity="0.34" stroke="var(--accent)" strokeWidth="3" />
          <circle cx="104" cy="114" r="34" fill="var(--accent)" opacity="0.55" />
          <circle cx="220" cy="132" r="52" fill="var(--bg3)" opacity="0.26" stroke="var(--accent)" strokeWidth="3" />
          <circle cx="220" cy="132" r="20" fill="var(--accent)" opacity="0.5" />
          <line x1="36" y1="56" x2="150" y2="196" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          <line x1="266" y1="66" x2="132" y2="198" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          <ellipse cx="150" cy="334" rx="92" ry="56" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="3" />
          <ellipse cx="150" cy="310" rx="82" ry="18" fill="none" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="2" />
          <rect x="76" y="352" width="12" height="88" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.35" />
          <rect x="212" y="352" width="12" height="88" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.35" />
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${20 + i * 10} ${222 + i * 18} q-18 ${24 + i * 8} -8 ${52 + i * 12}`} fill="none" stroke="var(--accent)" strokeOpacity={0.6 - i * 0.12} strokeWidth="2" />
          ))}
          <circle cx="64" cy="418" r="3" fill="var(--accent)" opacity="0.7" />
          <circle cx="250" cy="408" r="2.4" fill="var(--accent)" opacity="0.6" />
        </g>
      );
    case 'mist':
      return (
        <g>
          <Stars opacity={0.45} />
          <rect x="0" y="286" width="300" height="42" fill="var(--bg3)" opacity="0.1" />
          <rect x="0" y="342" width="300" height="34" fill="var(--bg3)" opacity="0.08" />
          <path d="M150 76 C198 76 228 134 250 258 C232 304 68 304 50 258 C72 134 102 76 150 76Z" fill="var(--bg1)" opacity="0.9" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <ellipse cx="150" cy="204" rx="36" ry="70" fill="var(--bg3)" opacity="0.24" />
          <path d="M150 300 V450" stroke="var(--accent)" strokeOpacity="0.26" strokeWidth="14" />
          <path d="M150 300 V450" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="2" />
          <path d="M84 366 C98 352 106 358 108 374 C108 388 92 394 84 384Z" fill="var(--bg1)" stroke="var(--ink)" strokeOpacity="0.4" strokeWidth="1.5" />
          <circle cx="112" cy="106" r="1.5" fill="var(--accent)" />
        </g>
      );
    case 'don':
      return (
        <g>
          <path d="M94 334 V204 Q94 118 150 118 Q206 118 206 204 V334Z" fill="var(--bg1)" opacity="0.94" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M112 334 V220 Q112 148 150 148 Q188 148 188 220 V334Z" fill="none" stroke="var(--accent)" strokeOpacity="0.22" />
          <g stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="1">
            <path d="M120 0 V184 M136 0 V170 M164 0 V170 M180 0 V184" />
          </g>
          <ellipse cx="150" cy="194" rx="28" ry="7" fill="var(--bg1)" />
          <rect x="133" y="178" width="34" height="16" rx="4" fill="var(--bg1)" />
          <circle cx="150" cy="216" r="17" fill="var(--bg2)" />
          <path d="M126 334 C126 282 174 282 174 334Z" fill="var(--bg2)" />
          <path d="M138 304 L150 314 L162 304" fill="none" stroke="var(--accent)" strokeOpacity="0.7" strokeWidth="2" />
          {[[54, 286], [246, 258], [68, 186]].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="16" fill="var(--accent)" opacity="0.9" />
              <path d={`M${x} ${y - 16} q8 -10 16 -6 q-6 8 -16 6Z`} fill="var(--bg3)" opacity="0.85" />
            </g>
          ))}
          <path d="M28 380 C64 362 100 372 150 366 C204 360 242 364 276 380" fill="none" stroke="var(--accent)" strokeOpacity="0.25" strokeWidth="2" />
          <circle cx="240" cy="128" r="5" fill="var(--bg3)" opacity="0.75" />
        </g>
      );
    case 'pulp':
      return (
        <g>
          <path d="M0 0 L126 0 L0 210Z" fill="var(--accent)" opacity="0.25" />
          <path d="M300 450 L174 450 L300 240Z" fill="var(--bg3)" opacity="0.28" />
          <g transform="rotate(-3 150 208)">
            <rect x="54" y="94" width="192" height="236" rx="8" fill="var(--bg1)" stroke="var(--accent)" strokeWidth="3" />
            <rect x="64" y="104" width="172" height="216" rx="4" fill="none" stroke="var(--ink)" strokeOpacity="0.22" />
            <text x="150" y="188" textAnchor="middle" fontFamily="Impact, 'Arial Black', sans-serif" fontSize="58" fontWeight="900" fill="var(--accent)" letterSpacing="2">
              PULP
            </text>
            <text x="150" y="232" textAnchor="middle" fontFamily="Impact, 'Arial Black', sans-serif" fontSize="30" fontWeight="700" fill="var(--ink)" letterSpacing="4">
              FICTION
            </text>
            <line x1="92" y1="250" x2="208" y2="250" stroke="var(--accent)" strokeWidth="2" />
            <circle cx="150" cy="278" r="13" fill="var(--bg3)" />
            <circle cx="150" cy="278" r="5" fill="var(--bg1)" opacity="0.5" />
          </g>
          {[[38, 74], [268, 116], [52, 350], [252, 372]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="6" fill="var(--bg1)" stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="1.5" />
          ))}
          <Stars opacity={0.2} />
        </g>
      );
    case 'rain':
      return (
        <g>
          <g stroke="var(--ink)" strokeOpacity="0.32" strokeWidth="1.4">
            {RAIN.map(([x, y], i) => (
              <line key={i} x1={x} y1={y} x2={x - 18} y2={y + 46} />
            ))}
          </g>
          <rect x="126" y="90" width="116" height="160" rx="4" fill="var(--accent)" opacity="0.22" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2.5" />
          <path d="M155 90 V250 M184 90 V250 M212 90 V250 M126 170 H242" stroke="var(--bg1)" strokeWidth="6" opacity="0.85" />
          <circle cx="212" cy="212" r="28" fill="var(--accent)" opacity="0.5" />
          <path d="M0 450 V352 C40 330 88 338 128 356 C164 372 196 360 224 342 C252 326 280 332 300 346 V450Z" fill="var(--bg1)" opacity="0.96" />
          <g fill="var(--bg1)">
            <circle cx="150" cy="322" r="19" />
            <path d="M120 394 C116 356 184 356 180 394 L192 450 H108Z" />
            <path d="M122 366 C102 348 96 320 98 300 C112 312 124 330 132 350Z" />
            <path d="M178 366 C200 348 208 320 206 300 C192 312 178 330 170 350Z" />
          </g>
          <path d="M92 236 C100 228 112 228 120 236" fill="none" stroke="var(--ink)" strokeOpacity="0.55" strokeWidth="1.5" />
        </g>
      );
    case 'arena':
      return (
        <g>
          <circle cx="150" cy="114" r="64" fill="var(--accent)" opacity="0.35" />
          <circle cx="150" cy="114" r="88" fill="none" stroke="var(--accent)" strokeOpacity="0.22" />
          {[22, 58, 220, 256].map((x) => (
            <g key={x}>
              <rect x={x} y="126" width="22" height="290" fill="var(--bg1)" opacity="0.94" />
              <rect x={x - 5} y="116" width="32" height="14" fill="var(--bg1)" />
              <rect x={x - 5} y="404" width="32" height="14" fill="var(--bg1)" />
            </g>
          ))}
          <path d="M80 116 H220" stroke="var(--bg1)" strokeWidth="18" opacity="0.9" />
          <path d="M66 392 L112 250 L152 196 L188 250 L234 392" fill="none" stroke="var(--ink)" strokeOpacity="0.18" strokeWidth="2" />
          <line x1="72" y1="376" x2="228" y2="206" stroke="var(--ink)" strokeOpacity="0.8" strokeWidth="4" strokeLinecap="round" />
          <line x1="228" y1="376" x2="72" y2="206" stroke="var(--ink)" strokeOpacity="0.8" strokeWidth="4" strokeLinecap="round" />
          <circle cx="150" cy="288" r="34" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M133 272 C133 246 167 246 167 272 L164 302 H136Z" fill="var(--bg1)" stroke="var(--ink)" strokeOpacity="0.4" strokeWidth="1.5" />
          <path d="M150 246 V278 M143 284 H157" stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="2" />
          <path d="M0 424 H300" stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="2" />
          <path d="M0 434 H300" stroke="var(--accent)" strokeOpacity="0.15" strokeWidth="8" />
        </g>
      );
    case 'kaleido':
      return (
        <g>
          {Array.from({ length: 16 }, (_, i) => {
            const a1 = i * 22.5 - 90;
            const a2 = a1 + 20;
            const [x1, y1] = polar(150, 190, 270, a1);
            const [x2, y2] = polar(150, 190, 270, a2);
            return (
              <path
                key={i}
                d={`M150 190 L${x1.toFixed(1)} ${y1.toFixed(1)} A270 270 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                fill={KALEIDO_COLORS[i % KALEIDO_COLORS.length]}
                opacity={i % 2 ? 0.36 : 0.62}
              />
            );
          })}
          <circle cx="150" cy="190" r="66" fill="var(--bg1)" opacity="0.92" stroke="var(--accent)" strokeWidth="4" />
          <circle cx="150" cy="190" r="46" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="3" strokeDasharray="6 8" />
          <circle cx="150" cy="190" r="26" fill="var(--accent)" />
          <ellipse cx="150" cy="190" rx="16" ry="9" fill="var(--bg1)" />
          <circle cx="150" cy="190" r="4" fill="var(--accent)" />
          {[0, 45, 90, 135].map((angle) => {
            const [x,y] = polar(150, 190, 104, angle);
            return <circle key={angle} cx={x} cy={y} r="4" fill="var(--ink)" opacity="0.75" />;
          })}
        </g>
      );
    case 'spirit':
      return (
        <g>
          <circle cx="228" cy="88" r="36" fill="var(--accent)" opacity="0.88" />
          <circle cx="228" cy="88" r="54" fill="none" stroke="var(--accent)" strokeOpacity="0.22" />
          <path d="M0 152 Q55 130 112 150 T224 146 T300 156 V194 Q224 172 150 190 T0 184Z" fill="var(--bg3)" opacity="0.24" />
          <g fill="var(--bg3)">
            <path d="M58 186 Q150 160 242 186 L242 202 Q150 178 58 202Z" />
            <rect x="78" y="212" width="144" height="12" rx="4" />
            <rect x="96" y="190" width="14" height="190" />
            <rect x="190" y="190" width="14" height="190" />
          </g>
          <rect x="94" y="196" width="18" height="12" fill="var(--accent)" opacity="0.7" />
          <rect x="188" y="196" width="18" height="12" fill="var(--accent)" opacity="0.7" />
          <path d="M0 388 Q50 370 100 388 T200 388 T300 388 V450 H0Z" fill="var(--bg1)" opacity="0.86" />
          {[404, 420, 436].map((y, i) => (
            <path key={y} d={`M0 ${y} Q50 ${y - 10} 100 ${y} T200 ${y} T300 ${y}`} fill="none" stroke="var(--ink)" strokeOpacity={0.28 - i * 0.06} strokeWidth="2" />
          ))}
          <circle cx="42" cy="278" r="12" fill="var(--accent)" opacity="0.85" />
          <rect x="40" y="258" width="4" height="14" fill="var(--bg1)" />
          <circle cx="260" cy="320" r="8" fill="var(--accent)" opacity="0.65" />
        </g>
      );
    case 'hotel':
      return (
        <g>
          <circle cx="44" cy="52" r="26" fill="var(--accent)" opacity="0.4" />
          <rect x="48" y="112" width="204" height="320" fill="var(--bg2)" opacity="0.92" stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="2" />
          <rect x="66" y="78" width="168" height="44" rx="4" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M66 78 L150 46 L234 78Z" fill="var(--accent)" opacity="0.65" />
          <circle cx="150" cy="100" r="11" fill="var(--bg1)" stroke="var(--accent)" strokeWidth="2" />
          {Array.from({ length: 24 }, (_, i) => {
            const col = i % 6;
            const row = Math.floor(i / 6);
            const lit = i % 5 === 0 || i % 7 === 0;
            return (
              <g key={i}>
                <rect x={72 + col * 28} y={164 + row * 42} width="16" height="26" rx="2" fill={lit ? 'var(--accent)' : 'var(--bg1)'} opacity={lit ? 0.8 : 0.62} />
                <path d={`M${80 + col * 28} ${164 + row * 42} V${190 + row * 42}`} stroke={lit ? 'var(--bg1)' : 'var(--ink)'} strokeOpacity="0.25" strokeWidth="1.2" />
              </g>
            );
          })}
          <rect x="132" y="352" width="36" height="56" rx="4" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.7" strokeWidth="2" />
          <path d="M94 430 H206" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="3" />
          <path d="M30 142 L48 134 M270 142 L252 134" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="2" />
          <Stars opacity={0.45} />
        </g>
      );
    case 'meadow':
      return (
        <g>
          <circle cx="234" cy="86" r="42" fill="var(--accent)" opacity="0.92" />
          <path d="M0 286 Q72 230 150 280 T300 260 V450 H0Z" fill="var(--bg2)" opacity="0.86" />
          <path d="M0 342 Q88 296 168 338 T300 322 V450 H0Z" fill="var(--bg1)" opacity="0.92" />
          <g transform="translate(0 0)">
            <ellipse cx="152" cy="348" rx="62" ry="46" fill="var(--ink)" opacity="0.92" />
            <circle cx="186" cy="306" r="30" fill="var(--ink)" opacity="0.95" />
            <ellipse cx="176" cy="252" rx="11" ry="34" fill="var(--ink)" opacity="0.94" transform="rotate(-14 176 252)" />
            <ellipse cx="206" cy="260" rx="11" ry="34" fill="var(--ink)" opacity="0.94" transform="rotate(18 206 260)" />
            <ellipse cx="100" cy="360" rx="14" ry="12" fill="var(--ink)" opacity="0.94" />
            <circle cx="196" cy="300" r="3" fill="var(--bg1)" />
            <circle cx="214" cy="312" r="2.4" fill="var(--bg1)" />
            <path d="M200 318 q8 4 14 0" fill="none" stroke="var(--bg1)" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="126" cy="388" rx="22" ry="9" fill="var(--bg1)" opacity="0.55" />
          </g>
          {[[54, 148], [88, 112], [242, 178]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${i * 18 - 20})`}>
              <ellipse cx="-6" cy="0" rx="7" ry="10" fill="var(--accent)" opacity="0.85" />
              <ellipse cx="6" cy="0" rx="7" ry="10" fill="var(--accent)" opacity="0.85" />
              <line x1="0" y1="-8" x2="0" y2="8" stroke="var(--bg1)" strokeWidth="1.5" />
            </g>
          ))}
          <g stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round">
            {[42, 64, 248, 272].map((x, i) => (
              <path key={x} d={`M${x} 422 q${i % 2 ? 8 : -8} -16 ${i % 2 ? 2 : -2} -28`} />
            ))}
          </g>
          <circle cx="56" cy="404" r="6" fill="var(--accent)" opacity="0.85" />
          <circle cx="262" cy="414" r="5" fill="var(--bg3)" opacity="0.9" />
        </g>
      );
    case 'ice':
      return (
        <g>
          <circle cx="70" cy="82" r="38" fill="var(--bg3)" opacity="0.58" />
          <Stars opacity={0.55} />
          <path d="M0 330 L78 168 L138 286 L196 138 L300 330 V450 H0Z" fill="var(--bg2)" opacity="0.94" />
          <path d="M78 168 L104 226 L84 218 L68 248 L58 222Z" fill="var(--bg3)" opacity="0.55" />
          <path d="M196 138 L224 206 L204 194 L188 236 L176 200Z" fill="var(--bg3)" opacity="0.5" />
          <path d="M0 352 Q84 318 164 350 T300 340 V450 H0Z" fill="var(--bg1)" opacity="0.65" />
          <path d="M0 398 Q100 366 178 400 T300 390 V450 H0Z" fill="var(--bg3)" opacity="0.38" />
          <path d="M18 236 C80 282 124 178 190 224 C228 250 258 246 286 208" fill="none" stroke="var(--accent)" strokeWidth="16" strokeLinecap="round" />
          <path d="M36 252 C80 270 108 242 122 224" fill="none" stroke="var(--accent)" strokeWidth="9" strokeLinecap="round" opacity="0.85" />
          <path d="M238 84 q22 -22 42 -6 q-8 14 4 28 q18 -4 28 16 q-24 4 -40 -10 q-18 8 -34 -4 q12 -10 0 -24Z" fill="var(--bg1)" opacity="0.85" />
          <path d="M0 450 V430 Q52 414 100 428 T200 426 T300 430 V450Z" fill="var(--bg1)" opacity="0.9" />
        </g>
      );
    case 'cyber':
      return (
        <g>
          <circle cx="214" cy="112" r="74" fill="var(--accent)" opacity="0.78" />
          <circle cx="214" cy="112" r="94" fill="none" stroke="var(--accent)" strokeOpacity="0.24" />
          {[18, 58, 104, 140, 176, 208, 238, 266, 282].map((x, i) => (
            <g key={x}>
              <rect x={x} y={230 - (i % 3) * 34} width={i % 2 ? 28 : 20} height={220 + (i % 3) * 34} fill="var(--bg1)" opacity="0.92" />
              <path d={`M${x + 8} 258 V412`} stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="4 18" strokeLinecap="round" />
            </g>
          ))}
          <g stroke="var(--accent)" strokeOpacity="0.28" strokeWidth="1.4">
            {[-160, -100, -50, 0, 50, 100, 160].map((dx) => (
              <line key={dx} x1="150" y1="306" x2={150 + dx} y2="450" />
            ))}
            {[322, 348, 382, 420].map((y) => (
              <line key={y} x1="0" y1={y} x2="300" y2={y} />
            ))}
          </g>
          <g transform="translate(96 128)" fill="var(--bg1)" stroke="var(--accent)" strokeWidth="2.5">
            <rect x="0" y="16" width="72" height="54" rx="12" />
            <rect x="16" y="34" width="40" height="16" rx="8" fill="var(--accent)" stroke="none" />
            <path d="M12 -12 V14 M60 -12 V14 M0 28 H-16 M72 28 H88" fill="none" strokeLinecap="round" />
            <rect x="18" y="74" width="36" height="24" rx="6" />
          </g>
          <path d="M0 420 H300" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
        </g>
      );
    case 'machine':
      return (
        <g>
          <g fill="none" stroke="var(--accent)" strokeOpacity="0.8">
            <circle cx="84" cy="132" r="54" strokeWidth="14" strokeDasharray="12 9" />
            <circle cx="84" cy="132" r="30" strokeWidth="4" />
            <circle cx="216" cy="112" r="40" strokeWidth="12" strokeDasharray="10 8" />
            <circle cx="216" cy="112" r="18" strokeWidth="3" />
            <circle cx="222" cy="288" r="62" strokeWidth="16" strokeDasharray="14 10" />
            <circle cx="222" cy="288" r="34" strokeWidth="4" />
          </g>
          <g fill="var(--bg1)">
            <circle cx="84" cy="132" r="10" />
            <circle cx="216" cy="112" r="7" />
            <circle cx="222" cy="288" r="11" />
          </g>
          <path d="M40 212 C120 236 150 300 116 374" fill="none" stroke="var(--bg3)" strokeWidth="12" strokeLinecap="round" opacity="0.55" />
          <path d="M170 178 C210 190 250 224 268 260" fill="none" stroke="var(--bg3)" strokeWidth="8" strokeLinecap="round" opacity="0.55" />
          <g transform="translate(74 256)">
            <path d="M0 46 C0 4 110 0 138 36 C150 54 140 86 106 96 L24 100 C4 94 -2 72 0 46Z" fill="var(--bg1)" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" />
            <circle cx="78" cy="52" r="24" fill="var(--bg3)" opacity="0.32" stroke="var(--accent)" strokeWidth="3" />
            <circle cx="78" cy="52" r="10" fill="var(--accent)" />
            <circle cx="78" cy="52" r="3" fill="var(--bg1)" />
            <path d="M24 100 V146 M106 96 V142" stroke="var(--bg3)" strokeOpacity="0.6" strokeWidth="7" strokeLinecap="round" />
          </g>
          <Stars opacity={0.55} />
        </g>
      );
    default:
      return (
        <g>
          <Stars opacity={0.6} />
          <circle cx="150" cy="200" r="76" fill="var(--bg1)" opacity="0.7" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="2" />
          <path d="M150 124 L176 238 L214 326" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
  }
}

export default function MovieArt({ movie, variant = 'poster', showTitle = true }) {
  const { palette, art, title = '', year } = movie;
  const style = {
    '--bg1': palette.bg1,
    '--bg2': palette.bg2,
    '--bg3': palette.bg3,
    '--accent': palette.accent,
    '--ink': palette.ink,
  };
  const titleClass =
    title.length > 26 ? 'art__title art__title--xs' : title.length > 16 ? 'art__title art__title--sm' : 'art__title';

  return (
    <div className={`art art--${art} art--${variant}`} style={style} aria-hidden="true">
      <svg className="art__svg" viewBox="0 0 300 450" preserveAspectRatio="xMidYMid slice" role="presentation">
        <Artwork type={art} />
      </svg>
      <span className="art__grain" />
      {showTitle && variant === 'poster' && (
        <div className="art__label">
          <span className="art__brand">FOX MOVIE</span>
          <span className={titleClass}>{title}</span>
          {year && <span className="art__year">{year}</span>}
        </div>
      )}
    </div>
  );
}
