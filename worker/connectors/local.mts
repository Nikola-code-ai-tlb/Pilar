// Node only. Do not import this module in a browser or the deployed Worker.
import { lookup } from 'node:dns'
import { get as http } from 'node:http'
import { get as https } from 'node:https'
import { Readable } from 'node:stream'
import ipaddr from 'ipaddr.js'
import { publicUrl, SourceError, type Transport } from './network.ts'

export function publicAddresses(addresses: { address: string }[]) {
  return (
    addresses.length > 0 &&
    addresses.every(({ address }) => {
      const ip = ipaddr.parse(address)
      if (ip.range() !== 'unicast') return false
      // Restrict v6 to global unicast. Also exclude transition and protocol
      // assignments, which can map otherwise valid v6 addresses to non-public v4.
      if (ip.kind() === 'ipv4') return true
      const [first, second, third] = ip.toByteArray()
      return (first & 0xe0) === 0x20 && !(first === 0x20 && second === 1 && third < 2)
    })
  )
}

export const localTransport: Transport = async (input, { headers, signal }) => {
  const url = publicUrl(input)
  const get = url.protocol === 'https:' ? https : http
  return new Promise<Response>((resolve, reject) => {
    const request = get(
      url,
      {
        agent: false,
        signal,
        headers: { ...headers, 'Accept-Encoding': 'identity' },
        // Resolve inside the socket lookup callback, so there is no second DNS
        // query between validation and connection. Keep the original TLS hostname.
        lookup(hostname, options, callback) {
          lookup(hostname, { all: true, order: 'ipv4first' }, (error, addresses) => {
            if (error) return callback(error, '')
            if (!publicAddresses(addresses)) {
              reject(new SourceError(400, 'This address is not a public website.'))
              return callback(new Error('Non-public destination'), '')
            }
            if (options.all) return callback(null, addresses)
            const first = addresses[0]
            callback(null, first.address, first.family)
          })
        },
      },
      (response) => {
        const status = response.statusCode ?? 502
        const headers = new Headers()
        if (response.headers['content-type']) headers.set('content-type', response.headers['content-type'])
        if (response.headers.location) headers.set('location', response.headers.location)
        const body = [204, 205, 304].includes(status)
          ? null
          : (Readable.toWeb(response) as ReadableStream<Uint8Array>)
        if (!body) response.resume()
        resolve(new Response(body, { status, headers }))
      },
    )
    request.once('error', reject)
  })
}
