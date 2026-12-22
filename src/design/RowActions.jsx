import { useEffect, useId, useRef } from 'react'
import './rowActions.css'

export default function RowActions({ label, children }) {
  const id = useId()
  const trigger = useRef(null)
  const panel = useRef(null)

  useEffect(() => {
    const menu = panel.current
    const button = trigger.current
    function position() {
      if (!menu.matches(':popover-open')) return
      const rect = button.getBoundingClientRect()
      const above = rect.bottom + menu.offsetHeight + 12 > window.innerHeight
      menu.style.top = Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, above ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4)) + 'px'
      menu.style.left = Math.max(8, Math.min(rect.right, window.innerWidth - 8) - menu.offsetWidth) + 'px'
    }
    function stopTracking() {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
    function syncMenu() {
      const open = menu.matches(':popover-open')
      if (open) {
        window.addEventListener('resize', position)
        window.addEventListener('scroll', position, true)
        position()
        menu.querySelector('button')?.focus({ preventScroll: true })
      } else stopTracking()
    }
    menu.addEventListener('toggle', syncMenu)
    return () => {
      menu.removeEventListener('toggle', syncMenu)
      stopTracking()
    }
  }, [])

  return <>
    <button ref={trigger} className="row-more" type="button" aria-label={label} popovertarget={id}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
        <circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/>
      </svg>
    </button>
    <div ref={panel} id={id} popover="auto" className="row-options" role="group" aria-label={label}
      onClick={event => { if (event.target.closest('button')) event.currentTarget.hidePopover() }}>
      {children}
    </div>
  </>
}
