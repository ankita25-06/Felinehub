import React from 'react';

/**
 * A cute cartoon cat drawn in the FelineHub palette.
 * `pupilRef` points at the group that holds the pupils so the parent can
 * move them (eye tracking) without re-rendering.
 */
export default function CatSVG({ pupilRef }) {
  return (
    <svg
      className="cat-svg"
      viewBox="0 0 200 200"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Tail */}
      <g className="cat-tail">
        <path
          d="M150 168 C192 162 196 116 172 104"
          fill="none"
          stroke="#567C8D"
          strokeWidth="14"
          strokeLinecap="round"
        />
      </g>

      {/* Body */}
      <ellipse cx="100" cy="150" rx="46" ry="40" fill="#567C8D" />
      <ellipse cx="100" cy="158" rx="28" ry="28" fill="#F5EFEB" />

      {/* Paws */}
      <ellipse cx="80" cy="190" rx="15" ry="8" fill="#F5EFEB" />
      <ellipse cx="120" cy="190" rx="15" ry="8" fill="#F5EFEB" />

      {/* Ears */}
      <path d="M60 64 L55 20 L94 48 Z" fill="#567C8D" />
      <path d="M140 64 L145 20 L106 48 Z" fill="#567C8D" />
      <path d="M64 52 L62 33 L80 46 Z" fill="#C8D9E6" />
      <path d="M136 52 L138 33 L120 46 Z" fill="#C8D9E6" />

      {/* Head */}
      <circle cx="100" cy="88" r="48" fill="#567C8D" />
      <ellipse cx="100" cy="103" rx="30" ry="23" fill="#F5EFEB" />
      <circle cx="66" cy="106" r="7" fill="#C8D9E6" opacity="0.8" />
      <circle cx="134" cy="106" r="7" fill="#C8D9E6" opacity="0.8" />

      {/* Eyes */}
      <ellipse cx="80" cy="84" rx="12" ry="14" fill="#FFFFFF" />
      <ellipse cx="120" cy="84" rx="12" ry="14" fill="#FFFFFF" />
      <g ref={pupilRef}>
        <ellipse cx="80" cy="86" rx="6" ry="9" fill="#2F4156" />
        <ellipse cx="120" cy="86" rx="6" ry="9" fill="#2F4156" />
        <circle cx="82" cy="82" r="2.5" fill="#FFFFFF" />
        <circle cx="122" cy="82" r="2.5" fill="#FFFFFF" />
      </g>

      {/* Nose, mouth, whiskers */}
      <path d="M94 100 L106 100 L100 108 Z" fill="#2F4156" />
      <path
        d="M100 108 Q94 117 88 111 M100 108 Q106 117 112 111"
        stroke="#2F4156"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M70 104 L40 98 M70 110 L38 114 M130 104 L160 98 M130 110 L162 114"
        stroke="#2F4156"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}