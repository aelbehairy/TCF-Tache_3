import { lazy } from 'react'
import raw from '../data/exam-listening.json'
import type { Exam } from '../types'
import Exams from './Exams'
import ExamsHome from './ExamsHome'
import AnswerWords from './AnswerWordsPage'
import WordSearch from './WordSearchPage'
import SelectionLookup from './SelectionLookup'

// The question bank is large, so it loads only when its tab is opened.
const QcmListening = lazy(() => import('./QcmListening'))

export default function Listening({ id, q }: { id?: string; q?: string }) {
  if (id === 'search') return <WordSearch skill="listening" exams={raw as Exam[]} q={q} />
  // Everywhere else, selecting a word tells whether it is only in correct answers.
  return <>{page(id, q)}<SelectionLookup skill="listening" exams={raw as Exam[]} /></>
}

function page(id?: string, q?: string) {
  return id === 'words' ? <AnswerWords skill="listening" exams={raw as Exam[]} /> : id === 'qcm' ? <QcmListening /> : id === undefined ? <ExamsHome skill="listening" exams={raw as Exam[]} /> : <Exams skill="listening" exams={raw as Exam[]} id={id} q={q} />
}
