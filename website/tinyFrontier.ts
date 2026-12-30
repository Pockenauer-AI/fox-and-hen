// Generated from independently verified Classic D row patterns.
import { frontier as base, urls as original } from './expandedFrontier.ts'
const additions = [
  {
    "name": "frontier117",
    "n": 9,
    "six": false,
    "groups": [
      "2231100"
    ],
    "raw": 8520120,
    "rows": 7719,
    "decoded": 4322640,
    "extras": 0,
    "bytes": 949405,
    "sha": "baf13c88ef71eab106fc3587588fd7febddb2a7a384ce49502f4e3a987e98918"
  },
  {
    "name": "frontier118",
    "n": 9,
    "six": false,
    "groups": [
      "2232000",
      "2230200",
      "2322000"
    ],
    "raw": 8033256,
    "rows": 7290,
    "decoded": 4082400,
    "extras": 0,
    "bytes": 892183,
    "sha": "fff272fe0ee0632e589be2ff0a996f858f629c8424a1f0dfa271e8f4a55909cd"
  },
  {
    "name": "frontier119",
    "n": 9,
    "six": false,
    "groups": [
      "2231010",
      "2231001",
      "2320200",
      "2160000"
    ],
    "raw": 8068032,
    "rows": 7316,
    "decoded": 4096960,
    "extras": 0,
    "bytes": 750398,
    "sha": "9b5afe55c625c1e135da1c9b4f58bbb32e0fba84344510ee7c4eb5dbe3b42239"
  },
  {
    "name": "frontier120",
    "n": 9,
    "six": false,
    "groups": [
      "2230110",
      "2230101",
      "2321010"
    ],
    "raw": 8033256,
    "rows": 7281,
    "decoded": 4077360,
    "extras": 0,
    "bytes": 689754,
    "sha": "2bf94e9babf1726e02ee6a344dd4e238c2255fb75bb5cef411e980d35938dfc7"
  },
  {
    "name": "frontier121",
    "n": 9,
    "six": false,
    "groups": [
      "2321100",
      "2312100",
      "2311200",
      "2311110",
      "2241000"
    ],
    "raw": 8033256,
    "rows": 7283,
    "decoded": 4078480,
    "extras": 0,
    "bytes": 885066,
    "sha": "cc4d349ef39412144514d74ec4bb83d31213b92ec71e9599cbb7a114725727a2"
  },
  {
    "name": "frontier122",
    "n": 9,
    "six": false,
    "groups": [
      "2311101",
      "2230011",
      "2240100",
      "2321001",
      "2312010",
      "2320110",
      "2312001",
      "2240010",
      "2320020"
    ],
    "raw": 8033256,
    "rows": 7289,
    "decoded": 4081840,
    "extras": 0,
    "bytes": 694675,
    "sha": "0a1c4dcdfc614493a2798c17e364499889bdd338ae2e292b2bb96fc52bc8dd26"
  },
  {
    "name": "frontier123",
    "n": 9,
    "six": false,
    "groups": [
      "2320101",
      "2151000",
      "2311011",
      "2240001",
      "2230020",
      "2230002",
      "2331000",
      "2330100",
      "2313000",
      "2310300",
      "2320011",
      "2311020",
      "2330010",
      "2330001",
      "2320002"
    ],
    "raw": 6387192,
    "rows": 5806,
    "decoded": 3251360,
    "extras": 0,
    "bytes": 599748,
    "sha": "e5e3cd35f9cd81745872ba30bcbf23f5f1871450b39ddb5cc589b5886f375559"
  }
]
export const frontier = { ...base, packs: [...base.packs, ...additions] }
export const urls = [
  ...original,
  new URL('./assets/frontier117.bin', import.meta.url),
  new URL('./assets/frontier118.bin', import.meta.url),
  new URL('./assets/frontier119.bin', import.meta.url),
  new URL('./assets/frontier120.bin', import.meta.url),
  new URL('./assets/frontier121.bin', import.meta.url),
  new URL('./assets/frontier122.bin', import.meta.url),
  new URL('./assets/frontier123.bin', import.meta.url),
]
