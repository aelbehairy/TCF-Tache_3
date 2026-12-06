import raw from '../data/qcm-listening.json'
import type { QcmData } from '../types'
import Qcm from './Qcm'

export default function QcmListening() {
  return <Qcm skill="listening" data={raw as unknown as QcmData} />
}
