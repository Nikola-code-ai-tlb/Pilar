// Expose only known messages. Keep addresses, IDs and raw driver errors out of logs.
export function generationLimitMessage(code: string | undefined) {
  if (code === 'PT432') return 'Please wait 15 seconds before requesting another lesson.'
  if (code !== 'PT430' && code !== 'PT431') return
  const kind = code === 'PT430' ? 'manual' : 'scheduled'
  console.warn(JSON.stringify({ event: 'generation_limit_reached', kind }))
  return 'Pilar has reached its daily limit for ' + kind + ' lessons. Try again after 00:00 UTC.'
}
