const text = 'Hello Pilar reader.'
const positions = Array.from(text.matchAll(/[a-z]+/gi), (match) => match.index)
const maxBytes = 256 * 1024

async function verifyRecording(response) {
  // The Neon gateway can stream the WAV without a Content-Length header.
  if (
    response.status !== 200 ||
    !response.body ||
    response.headers.get('content-type')?.split(';')[0] !== 'audio/wav' ||
    Number(response.headers.get('content-length')) > maxBytes
  ) {
    await response.body?.cancel()
    throw new Error()
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > maxBytes) throw new Error()
    chunks.push(chunk)
  }
  const wav = Buffer.concat(chunks)
  const duration = Number(response.headers.get('x-duration'))
  if (
    size <= 44 ||
    size % 2 !== 0 ||
    wav.toString('latin1', 0, 4) !== 'RIFF' ||
    wav.readUInt32LE(4) !== size - 8 ||
    wav.toString('latin1', 8, 16) !== 'WAVEfmt ' ||
    wav.readUInt32LE(16) !== 16 ||
    wav.readUInt16LE(20) !== 1 ||
    wav.readUInt16LE(22) !== 1 ||
    wav.readUInt32LE(24) !== 22050 ||
    wav.readUInt32LE(28) !== 44100 ||
    wav.readUInt16LE(32) !== 2 ||
    wav.readUInt16LE(34) !== 16 ||
    wav.toString('latin1', 36, 40) !== 'data' ||
    wav.readUInt32LE(40) !== size - 44 ||
    duration !== (size - 44) / 44100 ||
    !wav.subarray(44).some(Boolean)
  )
    throw new Error()

  const marks = JSON.parse(response.headers.get('x-word-marks'))
  if (!Array.isArray(marks) || marks.length !== positions.length) throw new Error()
  let previous = -1
  for (const [i, mark] of marks.entries()) {
    if (!Array.isArray(mark) || mark.length !== 2 || mark[0] !== positions[i]) throw new Error()
    const milliseconds = mark[1]
    if (!Number.isInteger(milliseconds) || milliseconds <= previous || milliseconds >= duration * 1000)
      throw new Error()
    previous = milliseconds
  }
  return duration
}

export async function checkSpeech(url, secret) {
  let stage = 'configuration'
  try {
    const endpoint = new URL(url)
    if (
      !/^br-[a-z0-9-]+-speech\.compute\.[a-z0-9.-]+\.neon\.tech$/.test(endpoint.hostname) ||
      endpoint.href !== 'https://' + endpoint.hostname + '/' ||
      typeof secret !== 'string' ||
      secret.trim().length < 32
    )
      throw new Error()

    const request = (speed, authenticated) =>
      fetch(endpoint.href, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
        headers: {
          'Content-Type': 'application/json',
          ...(authenticated && { Authorization: 'Bearer ' + secret }),
        },
        body: JSON.stringify({ text, language: 'en', speed }),
      })
    stage = 'anonymous access'
    const anonymous = await request('native', false)
    await anonymous.body?.cancel()
    if (anonymous.status !== 401) throw new Error()

    stage = 'native recording'
    const normal = await request('native', true)
    const native = await verifyRecording(normal)
    stage = 'slow recording'
    const slower = await request('slow', true)
    const slow = await verifyRecording(slower)
    if (slow <= native) throw new Error()
    stage = 'revision check'
    const revision = normal.headers.get('X-Pilar-Speech-Revision')
    if (
      revision !== slower.headers.get('X-Pilar-Speech-Revision') ||
      (revision !== null && !/^[a-f0-9]{64}$/.test(revision))
    )
      throw new Error()
    return revision
  } catch {
    // Transport and parsing errors can include private endpoints or response data.
    throw new Error('Speech check failed during ' + stage + '.')
  }
}
