// Opens a bank account statement PDF in the browser. The file and its password never leave the device.
import { readPdfLines, type AskPassword } from '../statement/read'
import { parseBankLines } from './parse'
import type { BankStatement } from './types'

export async function readBankStatement(file: File, askPassword: AskPassword, onStage?: (stage: number) => void): Promise<BankStatement> {
  const { lines, fingerprint } = await readPdfLines(file, askPassword, onStage)
  return { ...parseBankLines(lines), fingerprint }
}
