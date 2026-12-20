import { expect, it } from 'vitest'
import { encodeWav, toBase64 } from './wav'

it('writes a 16-bit mono WAV', () => {
  const wav = encodeWav(new Float32Array([0, 1, -2]), 16000)
  const view = new DataView(wav.buffer)
  expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe('RIFF')
  expect([view.getUint32(24, true), view.getUint32(40, true), wav.length]).toEqual([16000, 6, 50])
  expect([view.getInt16(46, true), view.getInt16(48, true)]).toEqual([32767, -32767])
  expect(atob(toBase64(wav)).length).toBe(50)
})
