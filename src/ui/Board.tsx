import type { CSSProperties } from 'react'
import { neighbors, nodes, type Position, type Side } from '../engine/index.ts'
import { ArtDefs } from './Art.tsx'

export const label = (id: number) => 'ABCDEFG'[nodes[id].x] + (nodes[id].y + 1)
export function pieceAt(p: Position, id: number) {
  const b = nodes[id].bit
  return p.hens & b ? 'hens' : p.foxes & b ? 'foxes' : null
}
const col = (id: number) => 60 + nodes[id].x * 80
const row = (id: number) => 60 + nodes[id].y * 80
export interface Motion {
  from: number
  to: number
  victim?: number
  side: Side
  token: number
}
interface BoardProps {
  position: Position
  selected?: number
  targets: number[]
  sources: number[]
  forced: boolean
  onPick: (id: number) => void
  editing: boolean
  labels: boolean
  flip?: boolean
  coordinates?: boolean
  showLegal?: boolean
  description?: (id: number) => string
  boardName?: string
  guide?: number[]
  variation?: boolean
  onMiss?: (id: number) => void
  motion?: Motion
  last?: number[]
  victims?: readonly number[]
}
export function Board({
  position,
  selected,
  targets,
  sources,
  forced,
  onPick,
  editing,
  labels,
  motion,
  last,
  victims,
  flip,
  coordinates,
  description,
  boardName,
  guide,
  variation,
  onMiss,
  showLegal = true,
}: BoardProps) {
  const active = motion?.to
  const x = (id: number) => (flip ? 600 - col(id) : col(id))
  const y = (id: number) => (flip ? 600 - row(id) : row(id))
  return (
    <div className="frame">
      <div className="wood">
        <svg
          viewBox="0 0 600 600"
          className="board"
          aria-label={boardName ?? 'Fox and Hen board'}
          role="group"
        >
          <ArtDefs />
          <rect
            x="10"
            y="10"
            width="580"
            height="580"
            rx="6"
            fill="none"
            stroke="#996634"
            strokeWidth="1.25"
            opacity=".65"
          />
          <rect
            x="14"
            y="14"
            width="572"
            height="572"
            rx="4"
            fill="none"
            stroke="#996634"
            strokeWidth=".8"
            opacity=".46"
          />
          {[0, 90, 180, 270].map((angle) => (
            <use
              key={angle}
              href="#sprig"
              opacity={coordinates ? 0.4 : 1}
              transform={'rotate(' + angle + ' 300 300) translate(26 26)'}
            />
          ))}
          <rect
            x="182"
            y={flip ? 342 : 22}
            width="236"
            height="236"
            rx="30"
            fill="#df7550"
            fillOpacity=".15"
            stroke="#b86042"
            strokeWidth="1.5"
            strokeOpacity=".75"
          />
          <rect
            x="187"
            y={flip ? 347 : 27}
            width="226"
            height="226"
            rx="26"
            fill="none"
            stroke="#b95234"
            strokeDasharray="4 4"
            opacity=".65"
          />
          {neighbors.map((list, i) =>
            list
              .filter((j) => i < j)
              .map((j) => (
                <line
                  key={j}
                  x1={x(i)}
                  x2={x(j)}
                  y1={y(i)}
                  y2={y(j)}
                  stroke="#63422c"
                  strokeWidth="3.1"
                />
              )),
          )}
          {nodes.map(({ id, house }) => (
            <g key={id} transform={'translate(' + x(id) + ' ' + y(id) + ')'}>
              <circle cy="1.6" r="20" fill="#fff3cd" />
              <circle
                r="19.5"
                stroke={house ? '#95482c' : '#85613d'}
                strokeWidth="2"
                fill={house ? 'url(#rose)' : 'url(#hole)'}
              />
              {!guide && last?.includes(id) && (
                <circle
                  r="32"
                  fill="#608562"
                  fillOpacity=".22"
                  stroke="#305940"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
              )}
              {forced && sources.includes(id) && (
                <circle r="34" fill="none" stroke="#b8311c" strokeWidth="3.5" strokeDasharray="7 3" />
              )}
              {selected === id && <circle r="34" fill="#fcfadd" stroke="#23513d" strokeWidth="4" />}
              {showLegal && targets.includes(id) && (
                <g className="destination">
                  <circle r="22" fill="#f3f5d6" stroke="#29583e" strokeWidth="3" />
                  <circle r="11" fill="#316749" />
                </g>
              )}
            </g>
          ))}
          {last && !guide && !editing && (
            <g aria-hidden pointerEvents="none" className="trail">
              {last.slice(1).map((id, i) => {
                const dx = x(id) - x(last[i]),
                  dy = y(id) - y(last[i])
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI
                const victim = victims?.[i]
                return (
                  <g key={i}>
                    <g transform={`translate(${x(id)} ${y(id)}) rotate(${angle})`}>
                      <path
                        d={'M-' + (Math.hypot(dx, dy) - 26) + ' 0H-36'}
                        stroke="#275740"
                        strokeWidth="5"
                        strokeDasharray="7 4"
                      />
                      <path d="M-29 0L-45 -9V9Z" fill="#275740" stroke="#fff1cd" strokeWidth="1.5" />
                    </g>
                    {victim !== undefined &&
                      !pieceAt(position, victim) &&
                      victim !== selected &&
                      !targets.includes(victim) && (
                        <g transform={`translate(${x(victim)} ${y(victim)})`}>
                          <circle r="16" fill="#fff1d2" stroke="#a04728" strokeWidth="2" />
                          <path
                            d="M-6 -6L6 6M6 -6L-6 6"
                            stroke="#95371f"
                            strokeWidth="4"
                            strokeLinecap="round"
                          />
                          {last.length > 2 && (
                            <g transform="translate(17 -17)">
                              <circle r="12" fill="#863820" />
                              <text
                                fill="white"
                                textAnchor="middle"
                                y="6"
                                fontSize="17"
                                fontWeight="bold"
                              >
                                {i + 1}
                              </text>
                            </g>
                          )}
                        </g>
                      )}
                  </g>
                )
              })}
            </g>
          )}
          {motion?.victim !== undefined && (
            <g
              key={'victim' + motion.token}
              className="vanish"
              transform={'translate(' + x(motion.victim) + ' ' + y(motion.victim) + ')'}
            >
              <use href="#hens" />
            </g>
          )}
          {nodes
            .map((n) => n.id)
            .sort((a, b) => Number(a === active) - Number(b === active))
            .map((id) => {
              const side = pieceAt(position, id)
              if (!side) return null
              return (
                <g key={id} transform={'translate(' + x(id) + ' ' + y(id) + ')'}>
                  <g
                    key={active === id ? motion?.token : 0}
                    className={active === id ? 'travel' : ''}
                    style={
                      motion && active === id
                        ? ({
                            '--dx': x(motion.from) - x(id) + 'px',
                            '--dy': y(motion.from) - y(id) + 'px',
                          } as CSSProperties)
                        : undefined
                    }
                  >
                    <use href={'#' + side} />
                  </g>
                </g>
              )
            })}
          {coordinates && (
            <g
              className="coords"
              textAnchor="middle"
              fill="#684425"
              fontSize="18"
              fontWeight="bold"
              stroke="#f7e1b8"
              strokeWidth="4"
              paintOrder="stroke"
            >
              {Array.from('ABCDEFG', (letter, i) => (
                <g key={letter}>
                  <text x={60 + 80 * (flip ? 6 - i : i)} y={585}>
                    {letter}
                  </text>
                  <text x={21} y={66 + 80 * (flip ? 6 - i : i)}>
                    {i + 1}
                  </text>
                </g>
              ))}
            </g>
          )}
          {guide && (
            <g
              className={variation ? 'guide variation' : 'guide'}
              style={{ pointerEvents: 'none' }}
              aria-hidden
            >
              {guide.map((id, i) => {
                const dx = i ? x(id) - x(guide[i - 1]) : 0,
                  dy = i ? y(id) - y(guide[i - 1]) : 0
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI
                return (
                  <g key={i} transform={'translate(' + x(id) + ' ' + y(id) + ')'}>
                    <circle r="33" fill="none" stroke="#fff9dc" strokeWidth="8" />
                    <circle r="33" fill="none" stroke="currentColor" strokeWidth="4" />
                    {!!i && (
                      <g transform={'rotate(' + angle + ')'}>
                        <path
                          d={'M-' + (Math.hypot(dx, dy) - 31) + ' 0H-27'}
                          stroke="#fff9dc"
                          strokeWidth="10"
                        />
                        <path
                          d={'M-' + (Math.hypot(dx, dy) - 31) + ' 0H-27'}
                          stroke="currentColor"
                          strokeWidth="6"
                        />
                        <path d="M-19 0L-37 -11V11Z" fill="currentColor" />
                      </g>
                    )}
                  </g>
                )
              })}
              {guide.map(
                (id, i) =>
                  (i === 0 || guide.length > 2) && (
                    <g key={i} transform={`translate(${x(id)} ${y(id)})`}>
                      <g transform={`translate(${guide.indexOf(id) !== i ? -24 : 24} -24)`}>
                        <circle r="13" fill="currentColor" stroke="#fff9dc" strokeWidth="2" />
                        <text textAnchor="middle" y="6" fill="white" fontSize="17" fontWeight="bold">
                          {i || '★'}
                        </text>
                      </g>
                    </g>
                  ),
              )}
            </g>
          )}
          {nodes.map(({ id, x: cx, y: cy }) => {
            const side = pieceAt(position, id)
            const enabled = editing || sources.includes(id) || targets.includes(id) || selected === id
            return (
              <g key={id} transform={'translate(' + x(id) + ' ' + y(id) + ')'}>
                {labels && (
                  <g>
                    <rect x="-32" y="21" width="64" height="18" rx="5" fill="#fff8e6" stroke="#967651" />
                    <text textAnchor="middle" y="34" fontSize="13" fill="#332616" fontWeight="bold">
                      {id} ({cx},{cy})
                    </text>
                  </g>
                )}
                <circle
                  className={'hit' + (enabled ? ' enabled' : '')}
                  r="38"
                  role="button"
                  aria-disabled={!enabled}
                  aria-label={
                    description?.(id) ??
                    label(id) + ' ' + (side ?? 'empty') + (targets.includes(id) ? ' destination' : '')
                  }
                  fill="transparent"
                  tabIndex={enabled ? 0 : -1}
                  data-cell={label(id)}
                  onClick={() => (enabled ? onPick(id) : onMiss?.(id))}
                  onKeyDown={(e) => {
                    if (e.key.startsWith('Arrow')) {
                      const direction = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1
                      const horizontal = e.key === 'ArrowRight' || e.key === 'ArrowLeft'
                      const priority = (i: number) =>
                        Math.abs(x(i) - x(id)) * (horizontal ? 1 : 2) +
                        Math.abs(y(i) - y(id)) * (horizontal ? 2 : 1)
                      const next = nodes
                        .map((n) => n.id)
                        .filter(
                          (i) =>
                            (editing || sources.includes(i) || targets.includes(i)) &&
                            direction * ((horizontal ? x : y)(i) - (horizontal ? x : y)(id)) > 0,
                        )
                        .sort((a, b) => priority(a) - priority(b))[0]
                      if (next !== undefined) {
                        e.preventDefault()
                        e.currentTarget.ownerSVGElement
                          ?.querySelector<SVGElement>('[data-cell="' + label(next) + '"]')
                          ?.focus()
                      }
                    }
                    if (['Enter', ' '].includes(e.key)) {
                      e.preventDefault()
                      if (enabled) onPick(id)
                      else onMiss?.(id)
                    }
                  }}
                >
                  <title>
                    {description?.(id) ?? label(id) + ' · ' + id + ' (' + cx + ', ' + cy + ')'}
                  </title>
                </circle>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
