import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

function fixture(reduced = false) {
  let now = 0, sequence = 0, cursor = 0, closed = 0
  const frames = new Map(), refs = []
  const node = {style: {}, getBoundingClientRect: () => ({width: 260}), setPointerCapture() {}}
  const ref = {current: node}
  let layout
  const context = {window: {matchMedia: () => ({matches: reduced})}, performance: {now: () => now}, requestAnimationFrame: fn => {frames.set(++sequence, fn); return sequence}, cancelAnimationFrame: id => frames.delete(id), useRef: value => refs[cursor++] ||= {current: value}, useCallback: fn => fn, useLayoutEffect: fn => {layout = fn}, useEffect() {}}
  vm.createContext(context)
  const source = fs.readFileSync('src/design/useDrawerMotion.js', 'utf8').replace(/^import .*\n/gm, '').replace('export default ', '')
  vm.runInContext(source + '\nglobalThis.motion = useDrawerMotion', context)
  let cleanup
  const render = open => {cleanup?.(); cursor = 0; const events = context.motion(ref, true, open, () => {closed++}); cleanup = layout(); return events}
  const step = (count = 1) => {for (let i = 0; i < count; i++) {now += 16; const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(now))}}
  const position = () => Number(node.style.transform.match(/translateX\(([-.\d]+)px\)/)[1])
  return {render, step, position, frames, node, closed: () => closed}
}

test('drawer reversals preserve position and settle without stranded animation frames', () => {
  const f = fixture()
  f.render(true); f.step(4)
  const opening = f.position()
  assert.ok(opening > -260 && opening < 0)
  f.render(false); assert.equal(f.position(), opening)
  f.step(5); const closing = f.position()
  f.render(true); assert.equal(f.position(), closing)
  f.step(100); assert.equal(f.position(), 0); assert.equal(f.frames.size, 0)
})

test('cancelled touch drag returns open; reduced motion reaches its target immediately', () => {
  const f = fixture(), events = f.render(true)
  f.step(100)
  const event = {pointerId: 1, pointerType: 'touch', target: {closest: () => null}, currentTarget: f.node, clientX: 200, clientY: 40, timeStamp: 0, preventDefault() {}}
  events.onPointerDown(event)
  events.onPointerMove({...event, clientX: 150, timeStamp: 16})
  assert.equal(f.position(), -50)
  events.onPointerCancel(); f.step(100)
  assert.equal(f.position(), 0); assert.equal(f.closed(), 0); assert.equal(f.frames.size, 0)
  const reduced = fixture(true)
  reduced.render(true); assert.equal(reduced.position(), 0); assert.equal(reduced.frames.size, 0)
  reduced.render(false); assert.equal(reduced.position(), -260); assert.equal(reduced.frames.size, 0)
})
