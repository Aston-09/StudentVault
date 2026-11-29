import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_UPLOAD_BYTES, validateUpload } from './uploadPolicy.js'

test('accepts supported types through the 10 MB boundary', () => {
  assert.deepEqual(
    validateUpload({ name: 'report.PDF', size: MAX_UPLOAD_BYTES }, ['pdf']),
    { extension: 'pdf', contentType: 'application/pdf' }
  )
  assert.deepEqual(
    validateUpload({ name: 'project.zip', size: 1 }, ['pdf', 'zip']),
    { extension: 'zip', contentType: 'application/zip' }
  )
})

test('rejects disallowed types and oversized files', () => {
  assert.throws(() => validateUpload({ name: 'project.zip', size: 1 }, ['pdf']), /supported file type/)
  assert.throws(() => validateUpload({ name: 'report.pdf', size: MAX_UPLOAD_BYTES + 1 }, ['pdf']), /10 MB/)
})
