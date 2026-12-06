import raw from '../data/qcm-reading.json'
import type { QcmData } from '../types'
import Qcm from './Qcm'

export default function QcmReading() {
  return <Qcm skill="reading" data={raw as unknown as QcmData} />
}
