export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

const mimeTypes = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  zip: 'application/zip'
}

export function validateUpload(file, allowedExtensions) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!allowedExtensions.includes(extension)) {
    throw new Error('Choose a supported file type.')
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Files must be 10 MB or smaller.')
  }
  return { extension, contentType: mimeTypes[extension] }
}
