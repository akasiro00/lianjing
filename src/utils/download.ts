export function sanitizeDownloadFileName(value: string, fallback = 'download') {
  return String(value || fallback)
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
}

export function downloadDataUrl(fileName: string, dataUrl: string) {
  if (!dataUrl) return

  const anchor = document.createElement('a')
  anchor.href = dataUrl
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    downloadDataUrl(fileName, url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function downloadJsonFile(fileName: string, data: unknown) {
  downloadBlob(
    fileName,
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
  )
}
