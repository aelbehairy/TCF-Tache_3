import { lazy } from 'react'
import raw from '../data/exam-reading.json'
import type { Exam } from '../types'
import Exams from './Exams'

// The question bank is large, so it loads only when its tab is opened.
const QcmReading = lazy(() => import('./QcmReading'))

export default function Reading({ id, q }: { id?: string; q?: string }) {
  return id === 'qcm' ? <QcmReading /> : <Exams skill="reading" exams={raw as Exam[]} id={id} q={q} />
}
