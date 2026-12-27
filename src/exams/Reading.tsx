import { lazy } from 'react'
import raw from '../data/exam-reading.json'
import type { Exam } from '../types'
import Exams from './Exams'
import ExamsHome from './ExamsHome'
import AnswerWords from './AnswerWordsPage'
import WordSearch from './WordSearchPage'

// The question bank is large, so it loads only when its tab is opened.
const QcmReading = lazy(() => import('./QcmReading'))

export default function Reading({ id, q }: { id?: string; q?: string }) {
  return id === 'search' ? <WordSearch skill="reading" exams={raw as Exam[]} /> : id === 'words' ? <AnswerWords skill="reading" exams={raw as Exam[]} /> : id === 'qcm' ? <QcmReading /> : id === undefined ? <ExamsHome skill="reading" exams={raw as Exam[]} /> : <Exams skill="reading" exams={raw as Exam[]} id={id} q={q} />
}
