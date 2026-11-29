import { writeFileSync } from 'node:fs'
import { exportDeal } from '../src/export.js'
import { finishedSample } from '../src/sample.js'

const text = exportDeal(finishedSample())
writeFileSync(new URL('../docs/sample-deal.txt', import.meta.url), text)
console.log(`wrote docs/sample-deal.txt (${text.split('\n').length} lines)`)
