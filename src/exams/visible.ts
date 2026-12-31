import type { Exam } from '../types'

/** Tests kept in the data but not shown: Free test 1, Free test 2 and the old test 41. */
export const HIDDEN_TESTS = new Set(['F1', 'F2', '41'])

/** The tests to show, and in each question's "also in" list only tests that are shown. */
export function visibleExams(all: Exam[]): Exam[] {
  return all
    .filter((e) => !HIDDEN_TESTS.has(String(e.id)))
    .map((e) => ({
      ...e,
      rows: e.rows.map((r) => (r.dup ? { ...r, dup: r.dup.split(',').filter((d) => !HIDDEN_TESTS.has(d.split('-')[0])).join(',') } : r)),
    }))
}
