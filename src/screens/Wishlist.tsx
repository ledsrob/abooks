import { Star } from 'lucide-react'
import { Screen } from '../components/Screen'

/** «Бажані» — повноцінно з'являться на етапі 4 (список, пріоритети, перетягування, пошук у каталозі). */
export function WishlistScreen({ hidden }: { hidden: boolean }) {
  return (
    <Screen title="Бажані" hidden={hidden}>
      <div className="library-empty">
        <Star size={56} strokeWidth={1.2} />
        <h2>Що хочеться прочитати</h2>
        <p>Тут буде список творів, які ви хочете прочитати, з нотатками й пріоритетами. З’явиться на етапі 4.</p>
      </div>
    </Screen>
  )
}
