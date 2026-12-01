import raw from '../data/exam-reading.json'
import type { Exam } from '../types'
import Exams from './Exams'

export default function Reading({ id }: { id?: string }) {
  return <Exams skill="reading" exams={raw as Exam[]} id={id} />
}
