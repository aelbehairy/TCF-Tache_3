import { lazy } from 'react'
import raw from '../data/exam-reading.json'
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
const QcmReading = lazy(() => import('./QcmReading'))
// Hidden tests (Free tests 1 and 2, the old 41) are left out everywhere.
const exams = visibleExams(raw as Exam[])

export default function Reading({ id, q }: { id?: string; q?: string }) {
  if (id === 'search') return <WordSearch skill="reading" exams={exams} q={q} />
  // Everywhere else, selecting a word tells whether it is only in correct answers.
  return <>{page(id, q)}<SelectionLookup skill="reading" exams={exams} /></>
}

function page(id?: string, q?: string) {
  return id === 'mistakes' ? <MistakesPage skill="reading" exams={exams} test={q} /> : id === 'results' ? <ResultsPage skill="reading" exams={exams} /> : id === 'words' ? <AnswerWords skill="reading" exams={exams} /> : id === 'qcm' ? <QcmReading /> : id === undefined ? <ExamsHome skill="reading" exams={exams} /> : <Exams skill="reading" exams={exams} id={id} q={q} />
}
