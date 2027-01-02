// Five views of each comprehension section: the answer keys of the tests, the results of every test,
// the B2–C2 question bank, the words found only in correct answers, and a search for any word.
import { ClipboardList, KeyRound, LayoutGrid, ListChecks, RotateCcw, TextSearch } from 'lucide-react'
import type { Skill } from './marks'

const BASE: Record<Skill, string> = { reading: '#/exam-lecture', listening: '#/exam-ecoute' }

export default function ExamTabs({ skill, current }: { skill: Skill; current: 'tests' | 'results' | 'mistakes' | 'qcm' | 'words' | 'search' }) {
  return (
    <nav className="chip-row exam-tabs" aria-label={skill === 'reading' ? 'Reading views' : 'Listening views'}>
      <a className="chip tone-tests" href={BASE[skill]} aria-current={current === 'tests' ? 'page' : undefined}>
        <ClipboardList size={16} aria-hidden="true" /> Tests: answer keys
      </a>
      <a className="chip tone-results" href={`${BASE[skill]}/results`} aria-current={current === 'results' ? 'page' : undefined}>
        <LayoutGrid size={16} aria-hidden="true" /> Results
      </a>
      <a className="chip tone-mistakes" href={`${BASE[skill]}/mistakes`} aria-current={current === 'mistakes' ? 'page' : undefined}>
        <RotateCcw size={16} aria-hidden="true" /> Mistakes
      </a>
      <a className="chip tone-qcm" href={`${BASE[skill]}/qcm`} aria-current={current === 'qcm' ? 'page' : undefined}>
        <ListChecks size={16} aria-hidden="true" /> Questions B2–C2
      </a>
      <a className="chip tone-words" href={`${BASE[skill]}/words`} aria-current={current === 'words' ? 'page' : undefined}>
        <KeyRound size={16} aria-hidden="true" /> Answer words
      </a>
      <a className="chip tone-search" href={`${BASE[skill]}/search`} aria-current={current === 'search' ? 'page' : undefined}>
        <TextSearch size={16} aria-hidden="true" /> Word search
      </a>
    </nav>
  )
}
