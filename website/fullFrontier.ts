// Generated from independently verified Classic D row patterns.
import { frontier as base, urls as original } from './frontier.ts'
const additions = [
  {
    "name": "frontier059",
    "n": 9,
    "six": false,
    "groups": [
      "3200310",
      "3201120",
      "3200220",
      "3210030",
      "3201030",
      "3200130",
      "3201201",
      "3200301",
      "3202011",
      "3210111",
      "3201111",
      "3200211",
      "3210021",
      "3201021",
      "3200121",
      "3200031",
      "3211002",
      "3202002",
      "3210102",
      "3201102",
      "3200202",
      "3210012",
      "3201012",
      "3200112",
      "3200022",
      "3210003",
      "3201003",
      "3200103",
      "3200013",
      "3120120",
      "3120030"
    ],
    "raw": 5936760,
    "rows": 5403,
    "decoded": 3025680,
    "extras": 0,
    "bytes": 576350,
    "sha": "19eda6eb0830dc5bfc376d04651fe8c428bbb01d07d31bc13582034afb57d69e"
  },
  {
    "name": "frontier060",
    "n": 9,
    "six": false,
    "groups": [
      "3120201",
      "3121011",
      "3120111",
      "3120021"
    ],
    "raw": 6885648,
    "rows": 6246,
    "decoded": 3497760,
    "extras": 0,
    "bytes": 656247,
    "sha": "f61e24c355097012baae70d799a08bd6f2765670eb008b527fd8651eb1c0e66e"
  },
  {
    "name": "frontier061",
    "n": 9,
    "six": false,
    "groups": [
      "3130002",
      "3121002",
      "3120102",
      "3120012",
      "3120003",
      "3031020",
      "3031101",
      "3040011",
      "3031011",
      "3040002"
    ],
    "raw": 6676992,
    "rows": 6063,
    "decoded": 3395280,
    "extras": 0,
    "bytes": 558509,
    "sha": "bb4311af63a47e7f39b829332ded3597c22e1a4a78ac914b46cc5df088b8cf0b"
  },
  {
    "name": "frontier062",
    "n": 9,
    "six": false,
    "groups": [
      "3031002"
    ],
    "raw": 405720,
    "rows": 369,
    "decoded": 206640,
    "extras": 0,
    "bytes": 32894,
    "sha": "1c8407b12eea60b63c7bae7984ca3c143acc546d0b7f9806daa5cda072e3c1f1"
  },
  {
    "name": "frontier063",
    "n": 10,
    "six": false,
    "groups": [
      "3230110",
      "3230020",
      "3231001",
      "3230101",
      "3230011",
      "3124000"
    ],
    "raw": 5100480,
    "rows": 5052,
    "decoded": 2596728,
    "extras": 0,
    "bytes": 538267,
    "sha": "b133f443812a1c3b2d7282ac04997672f590eff4c268a7a6ac766e0e1bb86241"
  },
  {
    "name": "frontier064",
    "n": 10,
    "six": false,
    "groups": [
      "3132100"
    ],
    "raw": 7810110,
    "rows": 7722,
    "decoded": 3969108,
    "extras": 0,
    "bytes": 1154195,
    "sha": "6b5a7ef2607ca3d451c238a1b054515c0f86c22565c0e6e9b0e56d09dad7af31"
  },
  {
    "name": "frontier065",
    "n": 11,
    "six": false,
    "groups": [
      "3232100"
    ],
    "raw": 7130970,
    "rows": 7722,
    "decoded": 3629340,
    "extras": 0,
    "bytes": 964730,
    "sha": "f7091804f00cb400cf66c9ea3dd8b3a09d21b39bbe73b0cafc5474f26291253e"
  }
]
export const frontier = { ...base, packs: [...base.packs, ...additions] }
export const urls = [
  ...original,
  new URL('./assets/frontier059.bin', import.meta.url),
  new URL('./assets/frontier060.bin', import.meta.url),
  new URL('./assets/frontier061.bin', import.meta.url),
  new URL('./assets/frontier062.bin', import.meta.url),
  new URL('./assets/frontier063.bin', import.meta.url),
  new URL('./assets/frontier064.bin', import.meta.url),
  new URL('./assets/frontier065.bin', import.meta.url),
]
