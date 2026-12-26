/** Banks offered in the card form, with each one's card colour. */
export const BANKS: [name: string, color: string][] = [
  ['KTC', '#3730A3'], ['KBank', '#6D28D9'], ['SCB', '#1E293B'], ['CardX', '#7C3AED'], ['Krungsri', '#92400E'],
  ['UOB', '#0F766E'], ['TTB', '#475569'], ['BBL', '#0369A1'], ['อื่นๆ', '#BE185D'],
]

export const bankColor = (name: string) => BANKS.find(([b]) => b === name)?.[1] ?? '#475569'
