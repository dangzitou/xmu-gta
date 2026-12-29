import './pauseMenu.css'

export type PauseCampus = 'xiangan' | 'siming' | 'malaysia'

export type PauseMenuOptions = {
  campus: PauseCampus
  online?: boolean
  nickname?: string
  pointerLockCanvas?: HTMLElement
  getWeatherLabel?: () => string
  onOpen?: () => void
  onClose?: () => void
  onSave?: () => string | void
  onLoad?: () => string | void
  onRespawn?: () => string | void
  onCycleWeather?: () => string | void
  onExit: () => void
}

export type PauseMenuHandle = {
  isOpen: () => boolean
  open: () => void
  close: () => void
  toggle: () => void
  syncHudHidden: (hidden: boolean) => void
  destroy: () => void
}

const CAMPUS_TITLE: Record<PauseCampus, string> = {
  xiangan: '翔安校区 · 敬贤路',
  siming: '思明校区 · 山海地形',
  malaysia: '马来西亚分校 · 雪邦',
}

const CAMPUS_LINKS: { id: PauseCampus; name: string; href: string }[] = [
  { id: 'xiangan', name: '翔安校区（东门 / 南强 1 线）', href: '?' },
  { id: 'siming', name: '思明校区（山海 / 芙蓉隧道）', href: '?campus=siming' },
  { id: 'malaysia', name: '马来西亚分校（雪邦主楼群）', href: '?campus=malaysia' },
]

/** Installs a GTA 6-styled in-game Pause & Exit Menu with ESC/P/pointerlockchange support. */
export function installPauseMenu(opts: PauseMenuOptions): PauseMenuHandle {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function' || !document.body) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      toggle: () => {},
      syncHudHidden: () => {},
      destroy: () => {},
    }
  }

  let openState = false
  let focusIdx = 0
  let wasLocked = false
  let ignoreNextUnlock = false

  // Subtle top-center HUD button so players can always pause/exit with a single click
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'g6-pause-trigger'
  trigger.innerHTML = '<span>⏸ 暂停 / 退出</span><kbd>ESC</kbd>'
  document.body.append(trigger)

  const overlay = document.createElement('div')
  overlay.id = 'xmu-pause-overlay'
  overlay.setAttribute('aria-hidden', 'true')

  const sessionText = opts.online
    ? `多人联机战局 · ${opts.nickname || '在线同学'}（暂停时战局保持实时同步）`
    : `单人漫游 · ${CAMPUS_TITLE[opts.campus]}`

  const actions: { id: string; label: string; sub: string; key: string; exit?: boolean; run: () => void }[] = [
    {
      id: 'resume',
      label: '继续游戏',
      sub: 'RESUME · 回到校园继续漫游',
      key: 'ESC',
      run: () => close(),
    },
  ]

  if (opts.onSave) {
    actions.push({
      id: 'save',
      label: '保存当前进度',
      sub: 'SAVE PROGRESS · 记录当前位置与报到状态',
      key: 'K',
      run: () => {
        const msg = opts.onSave?.()
        showFeedback(typeof msg === 'string' && msg ? msg : '✓ 已保存当前进度')
      },
    })
  }

  if (opts.onLoad) {
    actions.push({
      id: 'load',
      label: '读取上次存档',
      sub: 'LOAD SAVE · 回到上次保存的位置',
      key: 'L',
      run: () => {
        opts.onLoad?.()
        close()
      },
    })
  }

  if (opts.onRespawn) {
    actions.push({
      id: 'respawn',
      label: '回到出发起点',
      sub: 'RESPAWN · 卡住或迷路时一键回起点',
      key: 'HOME',
      run: () => {
        opts.onRespawn?.()
        close()
      },
    })
  }

  if (opts.onCycleWeather) {
    actions.push({
      id: 'weather',
      label: '切换天气 / 昼夜',
      sub: opts.getWeatherLabel ? `当前：${opts.getWeatherLabel()}` : '晴天 / 雨天 / 夜晚',
      key: 'T',
      run: () => {
        const nextLabel = opts.onCycleWeather?.()
        const subEl = overlay.querySelector('[data-action="weather"] .g6p-btn-sub')
        if (subEl && typeof nextLabel === 'string') subEl.textContent = `当前：${nextLabel}`
        if (typeof nextLabel === 'string') showFeedback(`✓ 天气已切换为：${nextLabel}`)
      },
    })
  }

  actions.push({
    id: 'exit',
    label: opts.online ? '退出联机战局并返回主菜单' : '退出到主菜单',
    sub: opts.online ? 'LEAVE SESSION · 释放昵称并返回 GTA 6 启动页' : 'EXIT TO MAIN MENU · 返回模式选择首页',
    key: 'EXIT',
    exit: true,
    run: () => {
      ignoreNextUnlock = true
      close()
      opts.onExit()
    },
  })

  const controlsList = opts.campus === 'xiangan'
    ? [
        ['WASD', '行走 / 骑行'],
        ['Shift', '加速奔跑'],
        ['Space', '跳跃 / 刹车'],
        ['F', '借单车 / 上下公交'],
        ['E', '报到 / 招手 / 下车铃'],
        ['V', '切换第一/第三/车外视角'],
        ['T', '切换晴雨昼夜'],
        ['K / L', '快速存档 / 读档'],
        ['M', '跨校区传送'],
        ['ESC / P', '暂停与退出菜单'],
      ]
    : [
        ['WASD', '移动漫游'],
        ['鼠标拖动', '环视视角'],
        ['1–9', '快速切换地标机位'],
        ['T', '切换晴雨昼夜'],
        ['H', '隐藏界面 HUD'],
        ['ESC / P', '暂停与退出菜单'],
      ]

  overlay.innerHTML = `
    <div class="g6p-backdrop" id="g6p-backdrop"></div>
    <div class="g6p-shell" role="dialog" aria-modal="true" aria-label="暂停菜单">
      <div class="g6p-main">
        <div class="g6p-head">
          <span class="g6p-vi">VI</span>
          <span class="g6p-kicker">GAME PAUSED // ${CAMPUS_TITLE[opts.campus]}</span>
        </div>
        <h2 class="g6p-title">游戏已暂停</h2>
        <div class="g6p-session${opts.online ? '' : ' is-solo'}"><i></i><span id="g6p-session-text"></span></div>
        <div class="g6p-actions">
          ${actions.map((a, i) => `
            <button type="button" class="g6p-btn${a.exit ? ' g6p-btn-exit' : ''}${i === 0 ? ' is-focused' : ''}" data-action="${a.id}" data-idx="${i}">
              <span class="g6p-btn-main">
                <span class="g6p-btn-label">${a.label}</span>
                <span class="g6p-btn-sub">${a.sub}</span>
              </span>
              <span class="g6p-btn-key">${a.key}</span>
            </button>
          `).join('')}
        </div>
        <div class="g6p-feedback" id="g6p-feedback"></div>
      </div>
      <div class="g6p-side">
        <div>
          <div class="g6p-sec-title">CONTROLS // 操作速查</div>
          <div class="g6p-keys-grid">
            ${controlsList.map(([k, d]) => `<div class="g6p-key-row"><kbd>${k}</kbd><span>${d}</span></div>`).join('')}
          </div>
        </div>
        <div>
          <div class="g6p-sec-title">SWITCH CAMPUS // 跨校区切换</div>
          <div class="g6p-campuses">
            ${CAMPUS_LINKS.map((c) => `
              <a class="g6p-campus-link${c.id === opts.campus ? ' is-here' : ''}" href="${c.href === '?' ? location.pathname : c.href}">
                <b>${c.name}</b>
                <span>${c.id === opts.campus ? '当前校区' : '前往 ↗'}</span>
              </a>
            `).join('')}
          </div>
        </div>
        <div class="g6p-foot-note">提示：按 ESC 或 P 可随时打开/关闭暂停菜单；联机模式下退出会立即断开并释放当前昵称。</div>
      </div>
    </div>
  `
  ;(overlay.querySelector('#g6p-session-text') as HTMLSpanElement).textContent = sessionText
  document.body.append(overlay)

  const feedbackEl = overlay.querySelector('#g6p-feedback') as HTMLDivElement
  const btnEls = [...overlay.querySelectorAll('.g6p-btn')] as HTMLButtonElement[]

  const showFeedback = (msg: string) => {
    feedbackEl.textContent = msg
  }

  const setFocus = (idx: number) => {
    focusIdx = ((idx % btnEls.length) + btnEls.length) % btnEls.length
    btnEls.forEach((b, i) => b.classList.toggle('is-focused', i === focusIdx))
  }

  const open = () => {
    if (openState) return
    openState = true
    feedbackEl.textContent = ''
    if (opts.getWeatherLabel) {
      const subEl = overlay.querySelector('[data-action="weather"] .g6p-btn-sub')
      if (subEl) subEl.textContent = `当前：${opts.getWeatherLabel()}`
    }
    setFocus(0)
    overlay.classList.add('is-open')
    overlay.setAttribute('aria-hidden', 'false')
    if (document.pointerLockElement) {
      ignoreNextUnlock = true
      try { document.exitPointerLock?.() } catch {}
    }
    opts.onOpen?.()
  }

  const close = () => {
    if (!openState) return
    openState = false
    overlay.classList.remove('is-open')
    overlay.setAttribute('aria-hidden', 'true')
    opts.onClose?.()
  }

  const toggle = () => {
    if (openState) close()
    else open()
  }

  trigger.onclick = (e) => {
    e.stopPropagation()
    toggle()
  }
  ;(overlay.querySelector('#g6p-backdrop') as HTMLDivElement).onclick = () => close()

  btnEls.forEach((btn, i) => {
    btn.addEventListener('mouseenter', () => setFocus(i))
    btn.onclick = () => actions[i].run()
  })

  // Opening Pause Menu automatically when browser pointer lock is exited via ESC
  const onPointerLockChange = () => {
    const lockedNow = Boolean(
      opts.pointerLockCanvas
        ? document.pointerLockElement === opts.pointerLockCanvas
        : document.pointerLockElement,
    )
    if (wasLocked && !lockedNow) {
      if (ignoreNextUnlock) {
        ignoreNextUnlock = false
      } else if (!openState) {
        open()
      }
    }
    wasLocked = lockedNow
  }
  document.addEventListener('pointerlockchange', onPointerLockChange)

  // Capture-phase keyboard handler so Pause Menu cleanly intercepts keys while open
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    if (
      e.target instanceof HTMLElement &&
      (e.target.isContentEditable || e.target.matches('input, textarea, select'))
    ) return

    if (openState) {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault()
        e.stopImmediatePropagation()
        setFocus(focusIdx + 1)
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault()
        e.stopImmediatePropagation()
        setFocus(focusIdx - 1)
      } else if (e.code === 'Enter') {
        e.preventDefault()
        e.stopImmediatePropagation()
        actions[focusIdx]?.run()
      } else {
        // Block gameplay hotkeys while pause menu is active
        e.stopImmediatePropagation()
      }
      return
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      // If pointer lock wasn't active, ESC/P opens the pause menu directly.
      // Let Escape also propagate so existing non-destructive listeners (e.g. auto = false) still work.
      if (!document.pointerLockElement) {
        open()
      }
    }
  }
  window.addEventListener('keydown', onKeyDown, true)

  return {
    isOpen: () => openState,
    open,
    close,
    toggle,
    syncHudHidden(hidden: boolean) {
      trigger.classList.toggle('is-hidden', hidden || openState)
    },
    destroy() {
      document.removeEventListener('pointerlockchange', onPointerLockChange)
      window.removeEventListener('keydown', onKeyDown, true)
      trigger.remove()
      overlay.remove()
    },
  }
}
