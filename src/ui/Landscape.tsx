// Layered, locally drawn countryside. Deterministic silhouettes keep the background static.
import { memo } from 'react'

export const Landscape = memo(function Landscape() {
  const wave = (i: number) => Math.sin(i * 37.4) * 0.5 + 0.5
  return (
    <div className="scenery" aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 1600 720" preserveAspectRatio="none">
        <defs>
          <linearGradient id="mist" x2="0" y2="1">
            <stop stopColor="#b6bc9e" />
            <stop offset="1" stopColor="#f4eedc" />
          </linearGradient>
          <g id="pine">
            <path d="M-1 0L0 -110L2 0Z" />
            {Array.from({ length: 11 }, (_, i) => (
              <path
                key={i}
                transform={'translate(0 ' + (-106 + i * 7.7) + ') scale(' + (0.22 + i * 0.085) + ')'}
                d="M0 -12Q-10 10 -24 17L-17 16L-25 21L-10 18L-12 21L0 16L14 21L11 18L26 21L17 16L23 17Q9 8 0 -12"
              />
            ))}
          </g>
        </defs>
        <g fill="#e9ddbd" opacity=".5">
          <path d="M0 139Q50 141 76 129Q124 117 151 134Q216 135 252 144H0ZM1360 203Q1391 193 1422 193Q1464 164 1524 192Q1576 186 1600 192V204Z" />
          <path d="M40 172Q115 161 164 173ZM1285 216Q1342 210 1412 217Z" />
        </g>
        <g stroke="#938362" opacity=".57" strokeWidth="2" fill="none">
          <path d="M72 225q8-2 14 6 3-10 12-10M114 200q7-1 11 4 4-7 11-7M133 237q6-1 9 4 3-6 10-7M1470 121q8-1 15 7 6-10 15-10M1514 149q6-1 12 4 3-7 11-8" />
        </g>
        <path
          fill="url(#mist)"
          opacity=".42"
          d="M0 299Q75 275 154 323T400 322L840 450L1220 390Q1300 355 1350 362Q1420 364 1500 310Q1550 286 1600 294V720H0Z"
        />
        <path
          fill="url(#mist)"
          opacity=".64"
          d="M0 421Q88 352 217 362T620 474L1190 423Q1400 362 1600 455V720H0Z"
        />
        {Array.from({ length: 150 }, (_, i) => {
          const x = i * 11,
            y = 455 + 42 * Math.sin(x / 118)
          return (
            <use
              key={i}
              href="#pine"
              fill="#acb196"
              opacity=".55"
              transform={'translate(' + x + ' ' + y + ') scale(' + (0.16 + 0.27 * wave(i)) + ')'}
            />
          )
        })}
        <path
          fill="#d2d2b2"
          d="M0 451Q196 534 378 442T790 550L1150 445Q1280 411 1414 451T1600 487V720H0Z"
        />
        <path fill="#b9c09f" d="M0 506Q240 540 444 648L1180 592Q1360 476 1600 450V720H0Z" />
        <path fill="#e1d8ae" d="M0 632Q210 540 347 542L1020 610Q1403 494 1600 547V720H0Z" />
        <g fill="#849274">
          {Array.from({ length: 35 }, (_, i) => {
            const x = i * 29
            return (
              <use
                key={i}
                href="#pine"
                transform={
                  'translate(' +
                  (i % 2 === 0 ? x : 1600 - x) +
                  ' ' +
                  (540 + x * 0.21) +
                  ') scale(' +
                  (0.42 + wave(i) * 1.32) +
                  ')'
                }
              />
            )
          })}
        </g>
        <path fill="#a2af8a" d="M0 493Q115 531 312 614L1240 698Q1460 569 1600 543V720H0Z" />
        <path fill="#829472" d="M0 632Q185 587 400 696L1290 720Q1400 601 1600 602V720H0Z" />
        {[false, true].map((flip) => (
          <g
            key={String(flip)}
            stroke="#686f51"
            strokeWidth="6"
            transform={flip ? 'translate(1600 -10) scale(-1 1)' : ''}
          >
            <path d="M-4 580L325 696M-4 600L325 710" />
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d={'M' + i * 49 + ' ' + (566 + i * 18) + 'l-4 64'} />
            ))}
          </g>
        ))}
        <path fill="#718365" d="M0 604Q160 655 387 707L1200 731Q1440 703 1600 615V720H0Z" />
      </svg>
    </div>
  )
})
