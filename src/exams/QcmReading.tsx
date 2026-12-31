import raw from '../data/qcm-reading.json'
import tests from '../data/exam-reading.json'
import type { Exam, QcmData } from '../types'
import Qcm from './Qcm'
import { withExamQuestions } from './qcmMerge'
import { visibleExams } from './visible'

// The PDF's questions, and the B2–C2 questions of the tests on this site that it does not have.
const data = withExamQuestions(raw as unknown as QcmData, visibleExams(tests as Exam[]))

export default function QcmReading() {
  return <Qcm skill="reading" data={data} />
}
