import raw from '../data/exam-listening.json'
import type { Exam } from '../types'
import Exams from './Exams'

export default function Listening({ id }: { id?: string }) {
  return <Exams skill="listening" exams={raw as Exam[]} id={id} />
}
