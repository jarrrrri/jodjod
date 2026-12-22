// Skeleton for JJ-16: money in, money out and transfers of a wallet (W3–W5). Props are final; the
// body is a placeholder. Opened with openSheet({ kind: 'walletFlow', walletId, mode }).
import { Sheet } from '../../components/ui/Sheet'
import { ComingSoon } from './ComingSoon'

const TITLE = { in: 'เงินเข้า', out: 'จ่ายออก', xfer: 'โอนระหว่างกระเป๋า' } as const

export interface WalletFlowProps {
  walletId: string
  mode: 'in' | 'out' | 'xfer'
}

export function WalletFlowSheet(props: WalletFlowProps) {
  return (
    <Sheet title={TITLE[props.mode]}>
      <ComingSoon />
    </Sheet>
  )
}
