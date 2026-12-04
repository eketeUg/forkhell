/** Property-based tests for the dungeon generator: same repo, same dungeon; every issue placed once, inside a room. */

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { GitCommit, GitIssue, GitPR, RepoMeta } from '@/types'
import { generateDungeon } from './dungeon'

const meta = (owner: string, name: string): RepoMeta => ({ owner, name, description: '', stars: 0, forks: 0, openIssues: 0, language: '', url: '' })

const commitsArb = fc.uniqueArray(
  fc.record({ sha: fc.stringMatching(/^[0-9a-f]{40}$/), message: fc.string({ maxLength: 60 }), author: fc.constant('a'), date: fc.constant(''), url: fc.constant('') }),
  { selector: (c) => c.sha, minLength: 5, maxLength: 25 }
) as fc.Arbitrary<GitCommit[]>

const issuesArb = fc.uniqueArray(
  fc.record({
    id: fc.integer({ min: 1, max: 1e6 }), number: fc.integer({ min: 1, max: 1e5 }), title: fc.string({ maxLength: 40 }),
    labels: fc.array(fc.constantFrom('bug', 'critical', 'enhancement', 'docs'), { maxLength: 2 }),
    state: fc.constant('open' as const), url: fc.constant(''), createdAt: fc.constant('2026-01-01T00:00:00Z'),
  }),
  { selector: (i) => i.id, maxLength: 40 }
) as fc.Arbitrary<GitIssue[]>

const prsArb = fc.uniqueArray(
  fc.record({ id: fc.integer({ min: 1, max: 1e6 }), number: fc.integer({ min: 1, max: 1e5 }), title: fc.string({ maxLength: 40 }), state: fc.constant('merged' as const), mergedAt: fc.constant('2026-01-01T00:00:00Z'), url: fc.constant('') }),
  { selector: (p) => p.id, maxLength: 20 }
) as fc.Arbitrary<GitPR[]>

const strip = (d: ReturnType<typeof generateDungeon>) => ({ ...d, generatedAt: '' })

describe('dungeon generator', () => {
  it('builds the same dungeon every time for the same repo', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 12 }), commitsArb, issuesArb, prsArb, (name, commits, issues, prs) => {
        const a = generateDungeon(meta('o', name), commits, issues, prs)
        const b = generateDungeon(meta('o', name), commits, issues, prs)
        expect(strip(a)).toEqual(strip(b))
      }),
      { numRuns: 100 }
    )
  })

  it('has 5 to 15 rooms, chained by doors, starting at the entrance and ending at the boss', () => {
    fc.assert(
      fc.property(commitsArb, issuesArb, prsArb, (commits, issues, prs) => {
        const d = generateDungeon(meta('o', 'r'), commits, issues, prs)
        expect(d.rooms.length).toBeGreaterThanOrEqual(5)
        expect(d.rooms.length).toBeLessThanOrEqual(15)
        expect(d.rooms[0].type).toBe('entrance')
        expect(d.rooms[d.rooms.length - 1].type).toBe('boss')
        d.rooms.forEach((r, i) => {
          if (i > 0) expect(r.connections).toContain(d.rooms[i - 1].id)
          if (i < d.rooms.length - 1) expect(r.connections).toContain(d.rooms[i + 1].id)
        })
      })
    )
  })

  it('places each issue at most once, always on a floor tile inside its room', () => {
    fc.assert(
      fc.property(commitsArb, issuesArb, prsArb, (commits, issues, prs) => {
        const d = generateDungeon(meta('o', 'r'), commits, issues, prs)
        const seen = new Set<number>()
        for (const room of d.rooms) {
          for (const m of [...room.monsters, ...room.loot]) {
            expect(m.position.x).toBeGreaterThanOrEqual(1)
            expect(m.position.y).toBeGreaterThanOrEqual(1)
            expect(m.position.x).toBeLessThanOrEqual(room.width - 2)
            expect(m.position.y).toBeLessThanOrEqual(room.height - 2)
          }
          for (const m of room.monsters) {
            expect(seen.has(m.sourceIssue.id)).toBe(false)
            seen.add(m.sourceIssue.id)
            expect(m.hp).toBe(m.maxHp)
          }
        }
        expect(d.rooms[0].monsters).toHaveLength(0) // the entrance is always safe
      })
    )
  })
})
