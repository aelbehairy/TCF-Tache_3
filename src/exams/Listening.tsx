import { lazy } from 'react'
import raw from '../data/exam-listening.json'
import type { Exam } from '../types'
import Exams from './Exams'
import ExamsHome from './ExamsHome'
import AnswerWords from './AnswerWordsPage'
import WordSearch from './WordSearchPage'
import SelectionLookup from './SelectionLookup'
import { visibleExams } from './visible'
import ResultsPage from './ResultsPage'
import MistakesPage from './MistakesPage'

// The question bank is large, so it loads only when its tab is opened.
const QcmListening = lazy(() => import('./QcmListening'))
// Hidden tests (Free tests 1 and 2, the old 41) are left out everywhere.
const exams = visibleExams(raw as Exam[])

export default function Listening({ id, q }: { id?: string; q?: string }) {
  if (id === 'search') return <WordSearch skill="listening" exams={exams} q={q} />
  // Everywhere else, selecting a word tells whether it is only in correct answers.
  return <>{page(id, q)}<SelectionLookup skill="listening" exams={exams} /></>
}

function page(id?: string, q?: string) {
  return id === 'mistakes' ? <MistakesPage skill="listening" exams={exams} test={q} /> : id === 'results' ? <ResultsPage skill="listening" exams={exams} /> : id === 'words' ? <AnswerWords skill="listening" exams={exams} /> : id === 'qcm' ? <QcmListening /> : id === undefined ? <ExamsHome skill="listening" exams={exams} /> : <Exams skill="listening" exams={exams} id={id} q={q} />
}
