import { SECTIONS, hash } from '@/lib/sections'
import { PRODUCT_NAME } from '@/lib/downloads'

export default function Brand({ home = true }: { home?: boolean }) {
  return (
    <a className="brand" href={(home ? '' : '/') + hash(SECTIONS.top)}>
      <img className="mark" src="/assets/logo.svg" alt="" width={28} height={28} />
      {PRODUCT_NAME}
    </a>
  )
}
