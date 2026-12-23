import { db } from '../lib/db'
import type { Installment, NewInstallment } from '../types/database'

export const listInstallments = () => db.list('installments')
export const addInstallment = (item: NewInstallment) => db.insert('installments', [item])
export const addInstallments = (items: NewInstallment[]) => db.insert('installments', items)
export const updateInstallment = (id: string, patch: Partial<Installment>) => db.update('installments', id, patch)
export const deleteInstallment = (id: string) => db.remove('installments', id)
