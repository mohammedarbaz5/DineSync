import { createHash } from 'node:crypto'
import { Session, Category, Menu, Table, venue } from '../models/data.js'
import { check, Failure } from '../utils/http.js'
import { spring } from '../clients/spring.js'
import type { Line, Dish, Order } from '../validators/input.js'
import { notify } from '../sockets/live.js'
export async function visit(session: string) {
  const s = await Session.findOne({ _id: session, active: true })
  check(s, 401, 'Session closed. Scan the table again.')
  return s
}
type Settings = Awaited<ReturnType<typeof venue>>
export function snapshot(row: Line, d: Dish, v: Settings, category: string) {
  check(
    d.available && !d.archived && category,
    409,
    d.name + ' is unavailable. Remove it or choose another dish.',
    'MENU_ITEM_UNAVAILABLE',
  )
  const size = d.sizes.find((x) => x.name === row.size)
  const extras = d.extras.filter((x) => row.extras.includes(x.name))
  check(
    size && d.spices.includes(row.spice) && extras.length === row.extras.length,
    422,
    'Choose valid options again.',
  )
  const item = {
    itemId: row.itemId,
    owner: row.owner,
    name: d.name,
    category,
    price: d.price,
    discount: d.discount,
    qty: row.qty,
    minutes: d.minutes,
    allergens: d.allergens,
    choices: [size, { name: row.spice, price: 0 }, ...extras],
    note: row.note,
    shared: row.shared,
    available: true,
  }
  const stamp = createHash('sha256')
    .update(JSON.stringify([item, v.tax, v.service]))
    .digest('hex')
  return { item, stamp }
}
export function location(v: Settings) {
  return { name: v.name, address: v.address, tax: v.tax, service: v.service, zone: v.zone }
}
export async function price(row: Line, v: Settings) {
  const d = await Menu.findById(row.itemId).lean()
  check(d, 404, 'This item is no longer listed.')
  const category = await Category.findOne({ _id: d.category, active: true, archived: false })
  return snapshot(row, d, v, category?.name || '')
}
export async function submit(session: string, key: string, version: number, trace: string) {
  const s = await visit(session)
  if (s.last?.key === key) {
    check(!s.cart.length || s.last.version === version, 409, 'Order key already used')
    return s.last.order
  }
  if (!s.pending) {
    check(s.__v === version, 409, 'The shared cart changed. Review it before confirming.')
    check(s.cart.length, 422, 'Your cart is empty.')
    const v = await venue()
    check(v.active && (await Table.exists({ _id: s.table, active: true })), 409, 'Ordering is paused.')
    const priced = await Promise.all(s.cart.map((row) => price(row, v)))
    if (priced.some((p, i) => s.cart[i].stamp !== p.stamp)) {
      s.cart.forEach((row, i) => (row.stamp = priced[i].stamp))
      await s.save()
      notify('cart:updated', session, s.__v)
      throw new Failure(
        409,
        'Prices or options changed. Check the updated total and confirm again.',
        'PRICE_CHANGED',
      )
    }
    const body = {
      key,
      session,
      cartVersion: version,
      table: s.number,
      venue: location(v),
      guests: s.participants.filter((p) => !p.left).map(({ id, name }) => ({ id, name })),
      items: priced.map((p) => p.item),
    }
    s.pending = { key, body, version }
    await s.save()
    notify('cart:updated', session, s.__v)
  }
  // A timeout can mean the write committed. Replay the exact stored request until its outcome is known.
  const pending = s.pending
  check(pending.key === key, 409, 'An order is pending. Retry that order first.')
  let order: Order
  try {
    order = await spring<Order>('/orders', pending.body, 'POST', trace)
  } catch (e) {
    if (e instanceof Failure && [409, 422].includes(e.status)) {
      await Session.updateOne(
        { _id: session, 'pending.key': key },
        { $unset: { pending: 1 }, $inc: { __v: 1 } },
      )
      notify('cart:updated', session)
    }
    throw e
  }
  const done = await Session.findOneAndUpdate(
    { _id: session, 'pending.key': key },
    {
      $set: { cart: [], last: { key, version: pending.version, order } },
      $unset: { pending: 1 },
      $inc: { __v: 1 },
    },
    { new: true },
  )
  if (done) notify('order:created', session, done.__v)
  return order
}
