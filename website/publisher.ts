// The build receives only explicitly approved public fields. The local file stays out of dist.
type Owner = { name: string; municipality: string; email: string; confirmed: boolean }
declare const __FOX_OWNER__: Owner
export function approvedOwner(raw: Partial<Owner> = {}): Owner {
  const blank = { name: '', municipality: '', email: '', confirmed: false }
  if (raw.confirmed !== true) return blank
  const { name, municipality, email } = raw
  if (!name?.trim() || !municipality?.trim() || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw Error('Complete the confirmed publisher information.')
  return { name: name.trim(), municipality: municipality.trim(), email, confirmed: true }
}
export const publisher = typeof __FOX_OWNER__ === 'undefined' ? approvedOwner() : __FOX_OWNER__
export const identified = publisher.confirmed
