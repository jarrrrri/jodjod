import { db } from '../lib/db'
import type { NewTransaction, Transaction } from '../types/database'

export const listTransactions = () => db.list('transactions')
/** All items of one chat message are saved together, or none are. */
export const addTransactions = (items: NewTransaction[]) => db.insert('transactions', items)
/** Safe to repeat: charges another device already saved are skipped. */
export const addSubscriptionCharges = (items: NewTransaction[]) => db.insertMissing('transactions', items)
export const updateTransaction = (id: string, patch: Partial<Transaction>) => db.update('transactions', id, patch)
export const deleteTransaction = (id: string) => db.remove('transactions', id)
/** JJ-100: all of them or none. */
export const deleteTransactions = (ids: string[]) => db.removeTransactions(ids)
