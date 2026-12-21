import { lazy } from 'react'
import raw from '../data/exam-listening.json'
import type { Exam } from '../types'
import Exams from './Exams'

// The question bank is large, so it loads only when its tab is opened.
const QcmListening = lazy(() => import('./QcmListening'))

export default function Listening({ id, q }: { id?: string; q?: string }) {
  return id === 'qcm' ? <QcmListening /> : <Exams skill="listening" exams={raw as Exam[]} id={id} q={q} />
}
