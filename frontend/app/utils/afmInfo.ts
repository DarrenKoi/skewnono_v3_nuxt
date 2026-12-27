// What the AFM pages read out of a measurement's Info section. Its values are
// text as the tool wrote them, so every rule about their shape lives here.
// No DOM/Nuxt imports so this runs under `node --test`.
import type { AfmInformation } from '~/composables/useAfmDetailApi'

// The Tip Width a measurement recorded, or null where it recorded none: the
// office stores the literal text 'NaN' for that (office 확인 2026-10-06).
// parseFloat, not Number, so a unit in the value ("40.9 nm") survives.
export const tipWidthOf = (information: AfmInformation): number | null => {
  const width = Number.parseFloat(String(information['Tip Width'] ?? ''))
  return Number.isFinite(width) ? width : null
}

// The wafer's slot: the 15-key layout's `Sample Location` (`Slot N`, the real
// slot — office 확인 2026-10-06) or the 13-key layout's `Slot No` (value shape
// OFFICE-VERIFY). The file name's `.nn` tail is NOT a slot.
export const infoSlot = (information: AfmInformation): string | undefined =>
  /Slot\s*(\d+)/i.exec(String(information['Sample Location'] ?? ''))?.[1]
  ?? /\d+/.exec(String(information['Slot No'] ?? ''))?.[0]

// One physical tip as text: its ID, then the seat it sits in (cassette, port,
// slot; `?` for a part not recorded). One Tip ID sits in several seats, so the
// ID alone does not say which tip (office 확인 2026-10-06). Null without an ID.
export const tipLabel = (parts: readonly unknown[]): string | null => {
  const [id, ...seat] = parts.map(part => String(part ?? '').trim())
  return id ? `${id} · ${seat.map(part => part || '?').join('/')}` : null
}
