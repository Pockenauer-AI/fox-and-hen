import {
  createInitialState,
  mask,
  startPosition,
  applyMove,
  inspect,
  type Side,
} from '../src/engine/index.ts'
import { code } from '../src/exact/schema.ts'
const start = createInitialState()
const custom = (hens: number[], foxes: number[], turn: Side = 'foxes') =>
  startPosition({ hens: mask(hens), foxes: mask(foxes), turn })
const advance = inspect(start).moves.find((m) => code(m) === '14>7|')!
export const lessons = [
  { name: 'advance', task: 'advanceTask', why: 'advanceWhy', s: start, answer: '13>6|' },
  {
    name: 'direction',
    task: 'directionTask',
    why: 'directionWhy',
    s: custom([13, 14, 15, 16, 17, 18, 19, 21, 22], [30, 32], 'hens'),
    answer: '13>20|',
    illegal: true,
  },
  {
    name: 'roam',
    task: 'roamTask',
    why: 'roamWhy',
    s: custom([0, 1, 2, 3, 4, 5, 6, 8, 9], [30, 32]),
    answer: '30>31|',
  },
  {
    name: 'priority',
    task: 'priorityTask',
    why: 'priorityWhy',
    s: applyMove(start, advance),
    answer: '8>6|7',
  },
  {
    name: 'chain',
    task: 'chainTask',
    why: 'chainWhy',
    s: custom([1, 4, 5, 20, 21, 22, 23, 24, 25, 26, 27, 28], [0, 31]),
    answer: '0>2>8|1,4',
  },
  {
    name: 'material',
    task: 'materialTask',
    why: 'materialWhy',
    s: custom([1, 20, 21, 22, 23, 24, 25, 26, 27], [0, 31]),
    answer: '0>2|1',
  },
  {
    name: 'finishHouse',
    task: 'finishTask',
    why: 'finishWhy',
    s: custom([0, 1, 2, 3, 4, 5, 8, 10, 16], [30, 32], 'hens'),
    answer: '16>9|',
  },
  {
    name: 'block',
    task: 'blockTask',
    why: 'blockWhy',
    s: custom([1, 3, 4, 5, 8, 17, 30, 31, 32], [0, 2], 'hens'),
    answer: '17>10|',
  },
] as const
