import { runGame, validateOptions, type GameOptions } from './GameRunner.ts'

export async function tournament(options: GameOptions, games: number) {
  validateOptions(options)
  if (!Number.isSafeInteger(games) || games < 1) throw new Error('Expected a positive game count')
  const outcomes = { hens: 0, foxes: 0, draw: 0, truncated: 0 }
  const reasons: Record<string, number> = {}
  let plies = 0,
    captured = 0
  const results = []
  const start = performance.now()
  for (let i = 0; i < games; i++) {
    const game = await runGame({ ...options, seed: (options.seed + i) >>> 0 })
    const { seed, winner, reason } = game
    results.push({ seed, winner, reason, plies: game.plies, captured: game.captured })
    outcomes[winner]++
    reasons[reason] = (reasons[reason] ?? 0) + 1
    plies += game.plies
    captured += game.captured
  }
  const elapsed = (performance.now() - start) / 1000
  return {
    summary: {
      games,
      outcomes,
      reasons,
      henWinRate: outcomes.hens / games,
      foxWinRate: outcomes.foxes / games,
      averagePlies: plies / games,
      averageCaptured: captured / games,
      gamesPerSecond: games / elapsed,
      movesPerSecond: plies / elapsed,
    },
    results,
  }
}
