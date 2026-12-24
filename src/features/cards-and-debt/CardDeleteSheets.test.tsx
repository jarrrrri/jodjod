// JJ-97: the linked rows page opens over the card delete pop-up and must cover it.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CardView } from '../../lib/calculators'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { CardDeleteDialog, CardLinkedPage } = await import('./CardDeleteSheets')

const card = { id: 'c1', card_name: 'บัตรทดสอบ', installments: [], subscriptions: [], owed: 0 } as unknown as CardView
/** z-index of the screen's outer element. */
const layer = (html: string) => Number(/^<div[^>]* class="[^"]*\bz-(\d+)/.exec(html)?.[1])

describe('card delete pop-up and linked rows page', () => {
  it('the page, opened later, is not under the pop-up', () => {
    const popup = layer(renderToStaticMarkup(<CardDeleteDialog card={card} />))
    const page = layer(renderToStaticMarkup(<CardLinkedPage card={card} />))
    expect(popup).toBeGreaterThan(0)
    expect(page).toBeGreaterThanOrEqual(popup)
  })
})
