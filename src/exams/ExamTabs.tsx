// Two views of each comprehension section: the answer keys of the 40 tests, and the B2–C2 question bank.
import { ClipboardList, ListChecks } from 'lucide-react'
import type { Skill } from './marks'

const BASE: Record<Skill, string> = { reading: '#/exam-lecture', listening: '#/exam-ecoute' }

export default function ExamTabs({ skill, current }: { skill: Skill; current: 'tests' | 'qcm' }) {
  return (
    <nav className="chip-row exam-tabs" aria-label={skill === 'reading' ? 'Reading views' : 'Listening views'}>
      <a className="chip tone-tests" href={BASE[skill]} aria-current={current === 'tests' ? 'page' : undefined}>
        <ClipboardList size={16} aria-hidden="true" /> Tests: answer keys
      </a>
      <a className="chip tone-qcm" href={`${BASE[skill]}/qcm`} aria-current={current === 'qcm' ? 'page' : undefined}>
        <ListChecks size={16} aria-hidden="true" /> Questions B2–C2
      </a>
    </nav>
  )
}
