// Opens a statement PDF (card or bank account) in the browser. The file and its password never leave the device.
import { pageLines, type TextPiece } from './lines'
import { parseLines } from './parse'
import { StatementError, type Statement } from './types'

export const MAX_STATEMENT_BYTES = 10 * 1024 * 1024

/** pdf.js is large: load it only when a statement is opened. */
async function loadPdfjs() {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs
}

async function fingerprint(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export type AskPassword = (wrong: boolean) => Promise<string | null>

/**
 * Opens a PDF and turns its pages into lines (see lines.ts), with a hash of the text.
 * `askPassword` is called when the file is locked; `wrong` is true after a wrong one.
 * It returns null when the user gives up. `onStage` gets 1 once opened, 2 once read.
 */
export async function readPdfLines(file: File, askPassword: AskPassword, onStage?: (stage: number) => void): Promise<{ lines: string[]; fingerprint: string }> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (String.fromCharCode(...head) !== '%PDF-') throw new StatementError('not_pdf')
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  task.onPassword = (answer: (password: string) => void, reason: number) => {
    void askPassword(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((password) => {
      if (password === null) void task.destroy()
      else answer(password)
    })
  }
  try {
    let doc
    try {
      doc = await task.promise
    } catch (err) {
      if (task.destroyed) throw new StatementError('password_cancelled')
      throw err instanceof Error && err.name === 'InvalidPDFException' ? new StatementError('not_pdf') : err
    }
    onStage?.(1)
    const lines: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const pieces: TextPiece[] = []
      for (const item of content.items) {
        if ('str' in item) pieces.push({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width })
      }
      lines.push(...pageLines(pieces))
    }
    onStage?.(2)
    return { lines, fingerprint: await fingerprint(lines.join('\n')) }
  } finally {
    void task.destroy()
  }
}

/** A credit card statement. */
export async function readStatement(file: File, askPassword: AskPassword, onStage?: (stage: number) => void): Promise<Statement> {
  const { lines, fingerprint } = await readPdfLines(file, askPassword, onStage)
  return { ...parseLines(lines), fingerprint }
}
