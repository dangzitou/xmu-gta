import { campusPlan, compass, destinations, mapPins, mapView } from './sepangMap'
import './sepangGuide.css'

type Guide = {
  hud: HTMLElement
  position: () => { x: number; z: number; angle: number }
  paused: () => boolean
  resetInput: () => void
  visit: (index: number) => void
}

export function installSepangGuide({ hud, position, paused, resetInput, visit }: Guide) {
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'my-map-button'
  trigger.setAttribute('aria-haspopup', 'dialog')
  trigger.setAttribute('aria-label', '校园地图')
  trigger.setAttribute('aria-keyshortcuts', 'G')
  trigger.innerHTML = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
    <path d="M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 3v12m6-10v12"/></svg>地图<kbd>G</kbd>`
  hud.querySelector('aside')!.prepend(trigger)
  const dialog = document.createElement('dialog')
  dialog.className = 'my-guide'
  dialog.setAttribute('aria-labelledby', 'my-map-title')
  document.body.append(dialog)

  let rows: HTMLButtonElement[] = []
  let active = 0
  let labels = ''
  let choose: (index: number) => void

  function open() {
    if (paused() || hud.hidden) return
    resetInput()
    const transfer = hud.querySelector('details')
    if (transfer) transfer.open = false
    const { x, z, angle } = position()
    if (!dialog.children.length) {
      dialog.innerHTML = `
        <div class="my-guide-top">
          <h2 id="my-map-title">雪邦 · 校园地图</h2>
          <span class="my-guide-keys">↑ ↓ 选择地点　Esc 关闭</span>
          <button class="my-close" aria-label="关闭地图" aria-keyshortcuts="Escape G" autofocus>×</button>
        </div>
        <div class="my-chart">
          <svg role="img" aria-label="马来西亚分校，北朝上">
            ${campusPlan()}<g class="my-pins"></g>
            <g class="my-here" pointer-events="none">
              <path d="M0 -7L-22 -40Q0 -52 22 -40Z" fill="#6df8ee" opacity=".35"/>
              <circle r="17" fill="#102735" stroke="#7df9ec" stroke-width="2"/>
              <path d="M0 -13L9 9L0 5L-9 9Z" fill="#76f8e9"/>
            </g>
          </svg>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
        </div>
        <div class="my-guide-index">
          <div class="my-guide-label"><span></span>直线距离</div>
          <div class="my-places" role="group" aria-label="按直线距离排序的地点，用上下方向键选择"></div>
        </div>
        <div class="my-guide-bottom">
          <div aria-live="polite"><strong></strong><span></span></div>
          <button class="my-visit">前往 <span aria-hidden="true">→</span></button>
        </div>`
      dialog.querySelector<HTMLButtonElement>('.my-close')!.onclick = () => dialog.close()
      // A rotation can shrink the list without changing its scroll position.
      new ResizeObserver(() => {
        if (dialog.open) rows[active].scrollIntoView({ block: 'nearest' })
      }).observe(dialog.querySelector('.my-places')!)
    }
    const chart = dialog.querySelector<SVGSVGElement>('.my-chart svg')!
    const view = mapView(x, z)
    chart.setAttribute('viewBox', view.join(' '))
    chart.querySelector('.my-legend')!.setAttribute('transform', `translate(${view[0] + 340} 0)`)
    const next = mapPins(x, z)
    if (labels !== next) {
      chart.querySelector('.my-pins')!.innerHTML = next
      labels = next
    }
    chart.querySelector('.my-here')!.setAttribute('transform', `translate(${z} ${-x}) rotate(${angle * 180 / Math.PI})`)
    dialog.style.setProperty('--facing', angle + 'rad')
    const places = destinations(x, z)
    dialog.querySelector('.my-guide-label span')!.textContent = '你的位置 · 朝' + compass(angle)
    const go = dialog.querySelector<HTMLButtonElement>('.my-visit')!
    const list = dialog.querySelector<HTMLElement>('.my-places')!
    const pins = chart.querySelectorAll<SVGGElement>('[data-place]')
    choose = i => {
      const { id, name, direction, metres } = places[i]
      rows[active].tabIndex = -1
      rows[active].setAttribute('aria-pressed', 'false')
      pins[places[active].id].classList.remove('is-target')
      active = i
      rows[i].tabIndex = 0
      rows[i].setAttribute('aria-pressed', 'true')
      pins[id].classList.add('is-target')
      rows[i].focus({ preventScroll: true })
      rows[i].scrollIntoView({ block: 'nearest' })
      dialog.querySelector('.my-guide-bottom strong')!.textContent = name
      dialog.querySelector('.my-guide-bottom div span')!.textContent = metres ? direction + ' · 直线 ' + metres + ' m' : '当前位置'
      go.setAttribute('aria-label', '前往' + name)
    }
    active = 0
    rows = places.map(({ id, name, metres }, i) => {
      const button = document.createElement('button')
      const distance = metres ? metres + ' m' : '当前位置'
      button.innerHTML = `<b>${id + 1}</b>${name}<span>${distance}</span>`
      button.setAttribute('aria-pressed', 'false')
      button.tabIndex = -1
      pins[id].classList.remove('is-target')
      button.onclick = pins[id].onclick = () => choose(i)
      return button
    })
    list.replaceChildren(...rows)
    go.onclick = () => {
      dialog.close()
      visit(places[active].id)
    }
    dialog.showModal()
    choose(0)
  }

  trigger.onclick = open
  // Register before the pause menu's capture listener. Escape should close
  // one surface only. Tab, Enter and Space keep their native dialog actions.
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    const key = event.code
    if (dialog.open) {
      event.stopImmediatePropagation()
      if (key === 'Escape' || key === 'KeyG') {
        event.preventDefault()
        if (!event.repeat) dialog.close()
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        event.preventDefault()
        choose((active + (key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length)
      }
    } else if (key === 'KeyG' && !event.repeat && !paused() && !hud.hidden) {
      event.preventDefault()
      event.stopImmediatePropagation()
      open()
    }
  }, true)
  return dialog
}
