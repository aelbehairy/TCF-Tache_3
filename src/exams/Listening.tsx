import { lazy } from 'react'
import raw from '../data/exam-listening.json'
import type { Exam } from '../types'
import Exams from './Exams'
import ExamsHome from './ExamsHome'
import AnswerWords from './AnswerWordsPage'
import WordSearch from './WordSearchPage'

// The question bank is large, so it loads only when its tab is opened.
const QcmListening = lazy(() => import('./QcmListening'))

export default function Listening({ id, q }: { id?: string; q?: string }) {
  return id === 'search' ? <WordSearch skill="listening" exams={raw as Exam[]} /> : id === 'words' ? <AnswerWords skill="listening" exams={raw as Exam[]} /> : id === 'qcm' ? <QcmListening /> : id === undefined ? <ExamsHome skill="listening" exams={raw as Exam[]} /> : <Exams skill="listening" exams={raw as Exam[]} id={id} q={q} />
}
