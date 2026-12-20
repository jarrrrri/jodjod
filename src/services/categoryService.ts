import { db } from '../lib/db'
import type { CustomCategory, NewCategory } from '../types/database'

export const listCategories = () => db.list('categories')
export const addCategory = (item: NewCategory) => db.insert('categories', [item])
export const updateCategory = (id: string, patch: Partial<CustomCategory>) => db.update('categories', id, patch)
/** The database moves its transactions back to the built-in category. */
export const deleteCategory = (id: string) => db.remove('categories', id)
