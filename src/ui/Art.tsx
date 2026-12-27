import type { Side } from '../engine/index.ts'

const paths = {
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
  step: 'M5 5v14l10-7zM19 5v14',
  board: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  analysis: 'M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14M15 15l6 6M7 12V10m3 2V7m3 5V9',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  settings:
    'M9 4l1-2h4l1 2 2 1 2.5-.2 2 3.4-1.6 2v3.6l1.6 2-2 3.4L17 19l-2 1-1 2h-4l-1-2-2-1-2.5.2-2-3.4 1.6-2v-3.6l-1.6-2 2-3.4L7 5zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  undo: 'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  redo: 'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
  restart: 'M3 4v6h6M3.3 10a9 9 0 1 1 2 8',
  history: 'M3 4v6h6M3.2 10a9 9 0 1 1 2 8M12 7v5l3 2',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 21v-2q0-5 7-5t7 5v2',
  bot: 'M5 7H19Q21 7 21 9V18Q21 20 19 20H5Q3 20 3 18V9Q3 7 5 7M12 3v4M10 3h2M8 12v3M16 12v3M1 12v3M23 12v3',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  barn: 'M2 11l3-6 7-3 7 3 3 6M4 10v11h16V10M8 21v-8h8v8M8 13l8 8m-8 0 8-8M11 8h2',
  feather: 'M3 21 15 9M6 18l1-8 6-6a5 5 0 0 1 7 7l-3 3h-5l2 2-2 1z',
  mirror: 'M12 2v3m0 4v6m0 4v3M8 5 2 17h6zM16 5l6 12h-6z',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  route:
    'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M7 6h9.5a3 3 0 1 1 0 6h-9a3 3 0 1 0 0 6H17',
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Fox({ logo = false }: { logo?: boolean }) {
  return (
    <g>
      <path
        fill={logo ? '#b93e22' : '#fff1d2'}
        d="M5 4Q13 6 20 12Q25 10 30 12Q37 6 45 4L42 23L46 30Q33 33 28 44Q25 48 22 44Q17 33 4 30L8 23Z"
      />
      <path fill={logo ? '#442619' : '#922411'} d="M9 9L17 15L11 20ZM41 9L33 15L39 20Z" />
      <path
        fill={logo ? '#ed7137' : '#ce3723'}
        d="M7 28Q10 10 25 12Q40 10 43 28Q32 26 25 41Q18 26 7 28Z"
      />
      <path
        fill={logo ? '#fff5de' : '#fff1d2'}
        d="M5 29Q15 25 25 38Q35 25 45 29Q30 34 27 44H23Q20 34 5 29Z"
      />
      <path
        fill={logo ? '#35261c' : '#681d13'}
        d="M13 23Q19 22 21 28Q15 28 13 23M37 23Q31 22 29 28Q35 28 37 23M21 40Q25 38 29 40Q28 45 25 45Q22 45 21 40"
      />
    </g>
  )
}
export function Hen({ color = false }: { color?: boolean }) {
  return (
    <g>
      <path
        fill={color ? '#b33a20' : 'currentColor'}
        d="M10 13Q5 6 11 8Q11 2 15 7Q20 1 19 8Q26 6 20 14L14 17Q15 26 9 23Q6 21 10 17L4 16Z"
      />
      <path
        fill={color ? '#e69b18' : 'currentColor'}
        d="M9 15Q10 8 17 10C25 11 21 22 29 22Q35 22 39 15Q42 17 40 22Q45 18 47 20L43 27L47 26Q46 32 39 34Q36 42 23 42Q6 42 8 28Q8 25 13 19L13 16Z"
      />
      <path
        fill={color ? '#fbd575' : '#f9c044'}
        opacity={color ? 1 : 0.75}
        d="M17 27Q21 22 27 26Q33 29 37 26Q33 36 23 35Q17 34 17 27"
      />
      <circle cx="15" cy="14" r="1.7" fill={color ? '#49321c' : '#ffd367'} />
      <path
        fill="none"
        stroke={color ? '#9d5514' : 'currentColor'}
        strokeWidth="2.4"
        strokeLinecap="round"
        d="M21 40v5h-3M28 40v5h-3"
      />
    </g>
  )
}

export function Badge({ side, size = 34 }: { side: Side; size?: number }) {
  return (
    <svg className="badge" aria-hidden="true" width={size} height={size} viewBox="0 0 50 50">
      {side === 'hens' ? <Hen color /> : <Fox logo />}
    </svg>
  )
}

export function ArtDefs() {
  return (
    <defs>
      <radialGradient id="gold" cx=".35" cy=".2" r=".82">
        <stop stopColor="#ffe99c" />
        <stop offset=".46" stopColor="#ffd45b" />
        <stop offset=".87" stopColor="#f4b52a" />
        <stop offset="1" stopColor="#e59a18" />
      </radialGradient>
      <radialGradient id="red" cx=".35" cy=".2" r=".86">
        <stop stopColor="#fb7551" />
        <stop offset=".6" stopColor="#e34229" />
        <stop offset="1" stopColor="#aa2518" />
      </radialGradient>
      <linearGradient id="hole" x2="0" y2="1">
        <stop stopColor="#b99b6f" />
        <stop offset=".22" stopColor="#d7bb8e" />
        <stop offset="1" stopColor="#e6cfa7" />
      </linearGradient>
      <linearGradient id="rose" x2="0" y2="1">
        <stop stopColor="#bb6550" />
        <stop offset=".25" stopColor="#dc9074" />
        <stop offset="1" stopColor="#efb49c" />
      </linearGradient>
      <filter id="shadow" x="-60%" y="-50%" width="220%" height="230%">
        <feDropShadow dx="1" dy="4" stdDeviation="3" floodColor="#603913" floodOpacity=".42" />
      </filter>
      {(['hens', 'foxes'] as const).map((s) => {
        const hen = s === 'hens'
        return (
          <g id={s} key={s} filter="url(#shadow)">
            <circle
              cy="3"
              r="27.5"
              fill={hen ? '#a95b0c' : '#80190d'}
              stroke={hen ? '#864910' : '#64170d'}
            />
            <circle
              r="27.5"
              fill={hen ? 'url(#gold)' : 'url(#red)'}
              stroke={hen ? '#b4710e' : '#8c2212'}
              strokeWidth="1.2"
            />
            <circle
              r="25.7"
              fill="none"
              stroke={hen ? '#fff5b0' : '#ffb592'}
              strokeWidth="1.5"
              opacity=".8"
            />
            <circle r="22.6" fill="none" stroke={hen ? '#d58814' : '#ab2819'} />
            <g transform="translate(-20 -20) scale(.8)" color="#81420d">
              {hen ? <Hen /> : <Fox />}
            </g>
          </g>
        )
      })}
      <g id="sprig" fill="#9a6937" opacity=".68">
        <path d="M0 0Q20 17 56 13M0 0Q17 20 13 56" stroke="#996331" strokeWidth="1.4" fill="none" />
        <path d="M14 8Q27 -3 39 6Q29 12 14 8M8 14Q-3 27 6 39Q12 29 8 14M19 18Q38 17 44 26Q28 28 19 18M18 19Q17 38 26 44Q28 28 18 19M30 30Q41 31 44 44Q31 41 30 30" />
        <circle cx="62" cy="13" r="2.4" />
        <circle cx="13" cy="62" r="2.4" />
      </g>
    </defs>
  )
}
