import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/** Visual effects only. No monitoring or data state is read or changed. */
export function PresentationMotion() {
  const { pathname } = useLocation()
  const haloRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const main = document.querySelector('main')
    if (!main) return

    const animations = new Set<Animation>()
    const revealed = new WeakSet<Element>()
    const play = (element: Element, delay = 0) => {
      if (preference.matches || revealed.has(element)) return
      revealed.add(element)
      const animation = element.animate([
        { opacity: 0.25, transform: 'translateY(32px)', filter: 'blur(4px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
      ], { duration: 850, delay, easing: 'cubic-bezier(.22,1,.36,1)' })
      animations.add(animation)
      animation.onfinish = () => animations.delete(animation)
    }

    const observer = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
        play(entry.target, Math.min(index * 80, 240))
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.08 })

    const scan = () => {
      main.querySelectorAll('.card, article, .page-heading, section > ul > li').forEach((element) => {
        if (!revealed.has(element)) observer.observe(element)
      })
    }
    scan()
    const mutations = new MutationObserver(scan)
    mutations.observe(main, { childList: true, subtree: true })
    const stop = () => {
      if (preference.matches) animations.forEach((animation) => animation.cancel())
    }
    preference.addEventListener('change', stop)
    return () => {
      observer.disconnect()
      mutations.disconnect()
      animations.forEach((animation) => animation.cancel())
      preference.removeEventListener('change', stop)
    }
  }, [pathname])

  useEffect(() => {
    const halo = haloRef.current
    if (!halo) return
    let frame = 0
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        halo.style.transform = `translate3d(${event.clientX - 22}px, ${event.clientY - 22}px, 0)`
        const interactive = event.target instanceof Element && event.target.closest('a, button, input, select, .card')
        halo.dataset.active = String(Boolean(interactive))
        halo.dataset.visible = 'true'
      })
    }
    const hide = () => { halo.dataset.visible = 'false' }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [])

  return <div ref={haloRef} className="presentation-halo" aria-hidden="true" />
}
