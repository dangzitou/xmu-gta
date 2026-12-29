import './launcher.css'
import type { GameSession, SpawnZoneId } from './scene/multiplayer'

const SPAWN_OPTIONS: { id: SpawnZoneId; name: string; sub: string }[] = [
  { id: 'east-gate', name: '东门广场', sub: '迎新主广场分散刷新' },
  { id: 'red-tent', name: '报到红棚', sub: '敬贤路迎新点' },
  { id: 'sports', name: '一期操场', sub: '运动场 / 校巴站' },
  { id: 'dewang', name: '德旺图书馆', sub: '中轴仪式广场' },
]

const RANDOM_NAMES = [
  '嘉庚晚风', '敬贤车神', '芙蓉黑天鹅', '南强冲浪手', '东门等车人',
  '翔安夜跑人', '一期干饭王', '白城听海', '群贤漫步者', '鹭岛骑行侠',
  '建南星光', '演武场风声', '思源湖影', '凌云路早八', '笃行不倦',
]

interface SceneCard {
  id: string
  num: string
  url: string
  region: string
  title: string
  subtitle: string
  tip: string
  pos: string
}

const SCENES: SceneCard[] = [
  {
    id: 'east-gate',
    num: '01',
    url: '/ui/cover/gta-east-gate.webp',
    region: "XIANG'AN · EAST GATE",
    title: '翔安 · 东门大道',
    subtitle: '厦门大学 · 九月新生报到日',
    tip: '踏出东门大道便是敬贤路，红棚报到点就在前方，路边凤凰自行车按 F 即可骑行。',
    pos: '58% 42%',
  },
  {
    id: 'su7',
    num: '02',
    url: '/ui/cover/gta-su7.webp',
    region: 'JINGXIAN AVE · XIAOMI SU7',
    title: '小米 SU7 · 敬贤大道',
    subtitle: '落日疾驰 · 环校车流',
    tip: '校园主干道汇集小米 SU7、城市车流与纯电校巴，步行与骑行穿越斑马线记得注意来车。',
    pos: '58% 52%',
  },
  {
    id: 'dewang',
    num: '03',
    url: '/ui/cover/gta-dewang.webp',
    region: 'CENTRAL AXIS',
    title: '德旺图书馆',
    subtitle: '翔安校区中轴地标',
    tip: '沿敬贤路向西直抵德旺图书馆与跨湖石桥，随时按 K 存档、按 L 读档继续漫游。',
    pos: '56% 42%',
  },
  {
    id: 'concert',
    num: '04',
    url: '/ui/cover/gta-concert.webp',
    region: 'NIGHTLIFE · LAKE STAGE',
    title: '俊海浩韵 · 夜间舞台',
    subtitle: '湖畔穹顶 · 霓虹夜色',
    tip: '进入多人联机可选择全服唯一代号，在校园中与在线同学同图实时步行、骑车、乘车。',
    pos: '52% 48%',
  },
  {
    id: 'furong',
    num: '05',
    url: '/ui/cover/gta-furong.webp',
    region: 'SIMING CAMPUS',
    title: '思明 · 芙蓉隧道',
    subtitle: '涂鸦长廊 · 山海校园',
    tip: '通过「探索校区」或游戏内按 M 键，随时无缝前往思明山海校区与马来西亚分校。',
    pos: '50% 46%',
  },
  {
    id: 'malaysia',
    num: '06',
    url: '/ui/cover/gta-malaysia.webp',
    region: 'SEPANG · XMUM',
    title: '马来西亚分校',
    subtitle: '热带椰林 · 嘉庚楼群',
    tip: '三个校区各自采用独立局部原点构建，跨海切换即可体验截然不同的风貌。',
    pos: '52% 42%',
  },
]

const CAMPUS_POSTCARDS = [
  {
    code: '01',
    name: '翔安校区',
    en: "XIANG'AN CAMPUS",
    tagline: '东门大道 · 敬贤路 · 德旺图书馆 · 南强 1 线',
    img: '/ui/cover/gta-east-gate.webp',
    href: '',
    current: true,
  },
  {
    code: '02',
    name: '思明校区',
    en: 'SIMING COAST',
    tagline: '群贤楼群 · 芙蓉隧道 · 演武场 · 白城山海',
    img: '/ui/cover/gta-furong.webp',
    href: '?campus=siming',
    current: false,
  },
  {
    code: '03',
    name: '马来西亚分校',
    en: 'XMU MALAYSIA',
    tagline: '雪邦主楼群 · 中心湖 · 热带椰林大道',
    img: '/ui/cover/gta-malaysia.webp',
    href: '?campus=malaysia',
    current: false,
  },
]

/** Official GTA VI-inspired logo geometry: giant sunset palm-reflected VI behind bold stacked XMU typography. */
const GTA6_LOGO_SVG = `
<svg class="g6-logo-svg" viewBox="0 0 540 246" role="img" aria-label="XMU GTA VI 鹭岛新生">
  <defs>
    <linearGradient id="g6ViGrad" x1="15%" y1="0%" x2="85%" y2="100%">
      <stop offset="0%" stop-color="#fff2a8"/>
      <stop offset="28%" stop-color="#ff9d6c"/>
      <stop offset="62%" stop-color="#ff3f8e"/>
      <stop offset="100%" stop-color="#6b34ff"/>
    </linearGradient>
    <linearGradient id="g6Rim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.88"/>
      <stop offset="48%" stop-color="#ffd5a6" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#30e8ff" stop-opacity="0.72"/>
    </linearGradient>
    <clipPath id="g6ViClip">
      <text x="272" y="198" text-anchor="middle"
            font-family="'Georgia','Times New Roman','Baskerville',serif"
            font-weight="900" font-size="226" letter-spacing="-8">VI</text>
    </clipPath>
    <filter id="g6Glow" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#ff3b88" flood-opacity="0.38"/>
    </filter>
    <filter id="g6TextShadow" x="-10%" y="-10%" width="125%" height="130%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#07050f" flood-opacity="0.86"/>
    </filter>
  </defs>

  <!-- Monumental GTA VI Sunset Roman Numeral Backdrop -->
  <g filter="url(#g6Glow)">
    <text x="272" y="198" text-anchor="middle"
          font-family="'Georgia','Times New Roman','Baskerville',serif"
          font-weight="900" font-size="226" letter-spacing="-8"
          fill="url(#g6ViGrad)" stroke="url(#g6ViGrad)" stroke-width="5" stroke-linejoin="round" paint-order="stroke fill">VI</text>
    <!-- Tropical palm silhouettes reflected inside the VI monogram -->
    <g clip-path="url(#g6ViClip)" opacity="0.46">
      <path d="M196 206 C198 164 210 132 232 108 C218 110 202 117 188 128 C202 110 220 98 242 97
               C226 83 205 78 182 84 C205 71 232 74 252 90 C257 68 250 48 238 35
               C258 49 268 70 264 93 C286 80 310 78 334 88 C308 90 286 98 270 112
               C290 112 310 120 324 136 C302 126 281 122 262 125 C244 150 236 180 238 212 Z" fill="#170826"/>
      <path d="M356 208 C358 176 367 152 383 135 C372 136 360 142 350 151 C360 136 374 127 390 126
               C379 116 364 112 348 117 C365 108 384 110 398 121 C406 108 421 105 436 111
               C420 113 408 119 399 130 C412 131 424 138 432 149 C417 141 405 139 392 141
               C380 158 374 180 375 210 Z" fill="#170826"/>
      <rect x="120" y="138" width="320" height="3" fill="#ffffff" opacity="0.34"/>
    </g>
    <text x="272" y="198" text-anchor="middle"
          font-family="'Georgia','Times New Roman','Baskerville',serif"
          font-weight="900" font-size="226" letter-spacing="-8"
          fill="none" stroke="url(#g6Rim)" stroke-width="2.2">VI</text>
  </g>

  <!-- Crisp Stacked White Editorial Wordmark Interlocking Over VI -->
  <g filter="url(#g6TextShadow)">
    <text x="272" y="90" text-anchor="middle"
          font-family="'Arial Black','Impact','Helvetica Neue',sans-serif"
          font-weight="900" font-size="16" letter-spacing="7.5" fill="#ffd9a0">GRAND CAMPUS AUTO</text>
    <text x="272" y="156" text-anchor="middle"
          font-family="'Arial Black','Impact','Helvetica Neue',sans-serif"
          font-weight="900" font-size="82" letter-spacing="3"
          fill="#ffffff" stroke="#0d0816" stroke-width="11" stroke-linejoin="round" paint-order="stroke fill">XMU GTA</text>
    <text x="272" y="186" text-anchor="middle"
          font-family="'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif"
          font-weight="800" font-size="17" letter-spacing="7" fill="#fff6eb">鹭 岛 新 生　·　九 月 报 到 日</text>
  </g>
</svg>
`

/** Zero-asset Web Audio API synthesizer for subtle GTA 6 tactile hover ticks & deep bass confirmation. */
function createUiAudio() {
  let ctx: AudioContext | null = null
  let muted = false

  const ensure = () => {
    if (muted) return null
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }

  return {
    isMuted: () => muted,
    toggle() {
      muted = !muted
      return muted
    },
    tick() {
      const c = ensure()
      if (!c) return
      const now = c.currentTime
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(520, now)
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.045)
      gain.gain.setValueAtTime(0.06, now)
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.048)
      osc.connect(gain).connect(c.destination)
      osc.start(now)
      osc.stop(now + 0.05)
    },
    confirm() {
      const c = ensure()
      if (!c) return
      const now = c.currentTime
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(150, now)
      osc.frequency.exponentialRampToValueAtTime(54, now + 0.22)
      gain.gain.setValueAtTime(0.14, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
      osc.connect(gain).connect(c.destination)
      osc.start(now)
      osc.stop(now + 0.25)
    },
  }
}

const stillMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function randomNick() {
  const base = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)]
  const num = Math.floor(10 + Math.random() * 89)
  return `${base}${num}`
}

async function fetchOnlineCount(): Promise<{ ok: boolean; online: number }> {
  try {
    const r = await fetch('/api/health', { cache: 'no-store' })
    if (!r.ok) return { ok: false, online: 0 }
    const d = await r.json()
    return { ok: !!d.ok, online: Number(d.online) || 0 }
  } catch {
    return { ok: false, online: 0 }
  }
}

async function checkNickname(name: string): Promise<{ available: boolean; message: string; normalized?: string }> {
  const trimmed = name.trim().replace(/\s+/g, ' ')
  if ([...trimmed].length < 2) return { available: false, message: '昵称至少需要 2 个字符' }
  if ([...trimmed].length > 16) return { available: false, message: '昵称最多 16 个字符' }
  if (/[\u0000-\u001f\u007f<>]/.test(trimmed)) return { available: false, message: '不能包含控制字符或 < >' }
  try {
    const r = await fetch(`/api/check-name?name=${encodeURIComponent(trimmed)}`, { cache: 'no-store' })
    if (!r.ok) return { available: false, message: '联机战局暂不可用，可先体验单人漫游' }
    const d = await r.json()
    return {
      available: !!d.available,
      message: d.available ? `✓ 「${trimmed}」可以使用，随时加入校园战局` : (d.message || '该昵称已被占用'),
      normalized: d.normalized,
    }
  } catch {
    return { available: false, message: '联机战局暂不可用，可先体验单人漫游' }
  }
}

/** GTA 6 (rockstargames.com/VI) aligned landing experience: full-bleed Vice-sunset art,
 *  parallax depth, fluid liquid-sweep buttons, postcard switcher, Explore Leonida drawer,
 *  frosted-glass online registration modal, and Web Audio tactile feedback. */
export function showLauncher(): Promise<GameSession> {
  return new Promise((resolve) => {
    const sfx = createUiAudio()
    const root = document.createElement('div')
    root.id = 'xmu-launcher'

    const bgLayersHtml = SCENES.map(
      (s, i) => `<div class="g6-bg-slide${i === 0 ? ' is-active' : ''}" style="background-image:url('${s.url}');background-position:${s.pos}"></div>`,
    ).join('')

    const postcardsHtml = SCENES.map(
      (s, i) => `
        <button type="button" class="g6-card${i === 0 ? ' is-active' : ''}" data-idx="${i}" aria-label="${s.title}">
          <span class="g6-card-img" style="background-image:url('${s.url}')"></span>
          <span class="g6-card-overlay"></span>
          <span class="g6-card-meta">
            <span class="g6-card-num">${s.num}</span>
            <span class="g6-card-name">${s.title}</span>
          </span>
          <span class="g6-card-bar"><i></i></span>
        </button>
      `,
    ).join('')

    const drawerCardsHtml = CAMPUS_POSTCARDS.map((c) => {
      const inner = `
        <span class="g6-post-img" style="background-image:url('${c.img}')"></span>
        <span class="g6-post-shade"></span>
        <span class="g6-post-body">
          <span class="g6-post-kicker">${c.code} // ${c.en}</span>
          <span class="g6-post-title">${c.name}${c.current ? '<em>当前</em>' : '<em>前往 ↗</em>'}</span>
          <span class="g6-post-desc">${c.tagline}</span>
        </span>
      `
      return c.href
        ? `<a class="g6-postcard" href="${c.href}">${inner}</a>`
        : `<button type="button" class="g6-postcard is-current" id="g6-drawer-stay">${inner}</button>`
    }).join('')

    root.innerHTML = `
      <!-- Full-bleed Parallax Vice-Sunset XMU Stage -->
      <div class="g6-backdrop" id="g6-backdrop">
        ${bgLayersHtml}
      </div>
      <div class="g6-atmosphere"></div>
      <div class="g6-grain"></div>

      <!-- Minimalist GTA 6 Floating Header -->
      <div class="g6-topbar" role="banner">
        <div class="g6-brand-mini">
          <span class="g6-vi-chip">VI</span>
          <span class="g6-brand-meta">XIAMEN UNIVERSITY · LU ISLAND</span>
        </div>
        <div class="g6-top-actions">
          <div class="g6-live-pill is-offline" id="xl-online-badge">
            <span class="g6-live-dot"></span>
            <span id="xl-online-text">检测联机大厅…</span>
          </div>
          <button type="button" class="g6-icon-btn" id="g6-mute" title="开关界面音效" aria-label="开关界面音效">
            <span id="g6-mute-lbl">SFX ON</span>
          </button>
          <button type="button" class="g6-menu-trigger" id="g6-open-drawer">
            <span>探索校区</span>
            <span class="g6-burger" aria-hidden="true"><i></i><i></i></span>
          </button>
        </div>
      </div>

      <!-- Left Editorial GTA 6 Hero & Interactive Menu Stack -->
      <div class="g6-hero" id="g6-hero">
        <div class="g6-logo-box" id="g6-logo-box">${GTA6_LOGO_SVG}</div>

        <nav class="g6-nav" aria-label="开始游戏模式">
          <button type="button" class="g6-btn g6-btn-solo is-focused" id="xl-solo" data-idx="0">
            <span class="g6-btn-fill"></span>
            <span class="g6-btn-accent"></span>
            <span class="g6-btn-text">
              <span class="g6-btn-en">STORY MODE</span>
              <span class="g6-btn-zh">单人漫游</span>
              <span class="g6-btn-sub">翔安东门报到 · 凤凰单车 · 南强1线纯电校巴</span>
            </span>
            <span class="g6-btn-arrow">→</span>
          </button>

          <button type="button" class="g6-btn g6-btn-online" id="xl-online" data-idx="1">
            <span class="g6-btn-fill"></span>
            <span class="g6-btn-accent"></span>
            <span class="g6-btn-text">
              <span class="g6-btn-en">XMU ONLINE</span>
              <span class="g6-btn-zh">多人联机</span>
              <span class="g6-btn-sub">自定义全服唯一昵称 · 同校实时漫游互动</span>
            </span>
            <span class="g6-btn-arrow">→</span>
          </button>

          <button type="button" class="g6-btn g6-btn-explore" id="g6-explore-btn" data-idx="2">
            <span class="g6-btn-fill"></span>
            <span class="g6-btn-accent"></span>
            <span class="g6-btn-text">
              <span class="g6-btn-en">EXPLORE LU ISLAND</span>
              <span class="g6-btn-zh">三大校区明信片</span>
              <span class="g6-btn-sub">翔安 · 思明山海 · 马来西亚分校</span>
            </span>
            <span class="g6-btn-arrow">↗</span>
          </button>
        </nav>
      </div>

      <!-- Right-Bottom Editorial Scene Caption & GTA 6 Postcard Strip -->
      <div class="g6-bottom" role="contentinfo">
        <div class="g6-controls-hint">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>ENTER</kbd> 确认</span>
          <span><kbd>TAB</kbd> 探索校区</span>
          <span><kbd>ESC</kbd> 返回</span>
        </div>

        <div class="g6-scene-dock">
          <div class="g6-scene-caption">
            <div class="g6-scene-region" id="g6-scene-region">${SCENES[0].region}</div>
            <div class="g6-scene-title" id="g6-scene-title">${SCENES[0].title}</div>
          </div>
          <div class="g6-postcards-strip" id="g6-strip">${postcardsHtml}</div>
        </div>
      </div>

      <!-- GTA 6 Frosted-Glass Online Registration Modal -->
      <div class="g6-modal-wrap" id="xl-join-panel" aria-hidden="true">
        <div class="g6-modal-scrim" id="g6-modal-scrim"></div>
        <div class="g6-modal" role="dialog" aria-modal="true" aria-labelledby="g6-modal-heading">
          <button type="button" class="g6-modal-close" id="g6-modal-close" aria-label="关闭">ESC ✕</button>
          <div class="g6-modal-kicker">XMU ONLINE // PUBLIC SESSION</div>
          <h2 class="g6-modal-title" id="g6-modal-heading">联机角色登记</h2>
          <p class="g6-modal-lead">设置你在校园中的唯一代号，进入后将实时显示在角色头顶并同步给在线同学。</p>

          <div class="g6-field-head">
            <label for="xl-nick">角色昵称（2–16 字符 · 每人唯一）</label>
            <button type="button" class="g6-ghost-pill" id="xl-random">随机生成 ↻</button>
          </div>
          <div class="g6-input-group">
            <input class="g6-input" id="xl-nick" type="text" maxlength="16" placeholder="例如：嘉庚晚风" autocomplete="off" />
            <button type="button" class="g6-cta" id="xl-go"><span>进入校园</span><i>→</i></button>
          </div>
          <div class="g6-hint" id="xl-hint">支持中文、字母或数字；重名将自动拦截提醒</div>

          <div class="g6-spawn-block">
            <div class="g6-spawn-label">出生区域（自动防叠模分散刷新 · 每频道 28 人自动分线）</div>
            <div class="g6-spawn-grid" id="g6-spawn-grid">
              ${SPAWN_OPTIONS.map((sp, i) => `
                <button type="button" class="g6-spawn-opt${i === 0 ? ' is-active' : ''}" data-spawn="${sp.id}">
                  <b>${sp.name}</b>
                  <span>${sp.sub}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- GTA 6 "Explore Leonida"-Style Slide-Over Campus Postcard Drawer -->
      <aside class="g6-drawer-wrap" id="g6-drawer" aria-hidden="true">
        <div class="g6-drawer-scrim" id="g6-drawer-scrim"></div>
        <div class="g6-drawer-panel">
          <div class="g6-drawer-head">
            <div>
              <div class="g6-drawer-kicker">EXPLORE LU ISLAND</div>
              <div class="g6-drawer-title">选择你的目的地</div>
            </div>
            <button type="button" class="g6-modal-close" id="g6-drawer-close">关闭 ✕</button>
          </div>
          <div class="g6-drawer-cards">${drawerCardsHtml}</div>
          <div class="g6-drawer-foot">三个校区均独立建模与原点校准，进入游戏后也可随时按 M 跨校区传送。</div>
        </div>
      </aside>
    `
    document.body.append(root)

    const backdrop = root.querySelector('#g6-backdrop') as HTMLDivElement
    const logoBox = root.querySelector('#g6-logo-box') as HTMLDivElement
    const bgSlides = [...root.querySelectorAll('.g6-bg-slide')] as HTMLDivElement[]
    const cardBtns = [...root.querySelectorAll('.g6-card')] as HTMLButtonElement[]
    const regionEl = root.querySelector('#g6-scene-region') as HTMLDivElement
    const titleEl = root.querySelector('#g6-scene-title') as HTMLDivElement
    const onlineBadge = root.querySelector('#xl-online-badge') as HTMLDivElement
    const onlineText = root.querySelector('#xl-online-text') as HTMLSpanElement

    const soloBtn = root.querySelector('#xl-solo') as HTMLButtonElement
    const onlineBtn = root.querySelector('#xl-online') as HTMLButtonElement
    const exploreBtn = root.querySelector('#g6-explore-btn') as HTMLButtonElement
    const navBtns = [soloBtn, onlineBtn, exploreBtn]

    const modalWrap = root.querySelector('#xl-join-panel') as HTMLDivElement
    const input = root.querySelector('#xl-nick') as HTMLInputElement
    const hint = root.querySelector('#xl-hint') as HTMLDivElement
    const goBtn = root.querySelector('#xl-go') as HTMLButtonElement

    const drawerWrap = root.querySelector('#g6-drawer') as HTMLElement
    const muteBtn = root.querySelector('#g6-mute') as HTMLButtonElement
    const muteLbl = root.querySelector('#g6-mute-lbl') as HTMLSpanElement

    let onlineAlive = false
    let focusIdx = 0
    let sceneIdx = 0

    const saved = (() => { try { return localStorage.getItem('xmu-gta-nick') || '' } catch { return '' } })()
    if (saved) input.value = saved

    const spawnBtns = [...root.querySelectorAll('.g6-spawn-opt')] as HTMLButtonElement[]
    let selectedSpawn: SpawnZoneId = (() => {
      try {
        const s = localStorage.getItem('xmu-gta-spawn') as SpawnZoneId | null
        if (s && SPAWN_OPTIONS.some((o) => o.id === s)) return s
      } catch {}
      return 'east-gate'
    })()
    const applySpawnSelection = (id: SpawnZoneId) => {
      selectedSpawn = id
      spawnBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.spawn === id))
    }
    applySpawnSelection(selectedSpawn)
    spawnBtns.forEach((b) => {
      b.onclick = () => {
        sfx.tick()
        applySpawnSelection((b.dataset.spawn as SpawnZoneId) || 'east-gate')
      }
    })

    const setScene = (idx: number, withSound = false) => {
      const next = ((idx % SCENES.length) + SCENES.length) % SCENES.length
      if (next === sceneIdx && withSound) return
      sceneIdx = next
      bgSlides.forEach((el, i) => {
        el.classList.toggle('is-active', i === sceneIdx)
      })
      cardBtns.forEach((btn, i) => {
        btn.classList.toggle('is-active', i === sceneIdx)
      })
      regionEl.textContent = SCENES[sceneIdx].region
      titleEl.textContent = SCENES[sceneIdx].title
      if (withSound) sfx.tick()
    }

    const setFocus = (idx: number, withSound = true) => {
      const next = ((idx % navBtns.length) + navBtns.length) % navBtns.length
      if (next !== focusIdx && withSound) sfx.tick()
      focusIdx = next
      navBtns.forEach((b, i) => b.classList.toggle('is-focused', i === focusIdx))
      if (focusIdx === 0) setScene(0, false)
      else if (focusIdx === 1) setScene(1, false)
      else if (focusIdx === 2) setScene(4, false)
    }

    // Subtle mouse-driven GTA 6 3D depth parallax (disabled when system prefers reduced motion)
    let rafId = 0
    let targetX = 0
    let targetY = 0
    let curX = 0
    let curY = 0
    const onPointerMove = (e: PointerEvent) => {
      if (stillMotion()) return
      targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2
      targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2
      if (!rafId) {
        const tick = () => {
          curX += (targetX - curX) * 0.08
          curY += (targetY - curY) * 0.08
          backdrop.style.transform = `translate3d(${(-curX * 16).toFixed(1)}px, ${(-curY * 10).toFixed(1)}px, 0) scale(1.04)`
          logoBox.style.transform = `translate3d(${(curX * 7).toFixed(1)}px, ${(curY * 5).toFixed(1)}px, 0)`
          if (Math.abs(targetX - curX) > 0.004 || Math.abs(targetY - curY) > 0.004) {
            rafId = requestAnimationFrame(tick)
          } else {
            rafId = 0
          }
        }
        rafId = requestAnimationFrame(tick)
      }
    }
    if (!stillMotion()) window.addEventListener('pointermove', onPointerMove, { passive: true })

    const refreshOnline = async () => {
      const status = await fetchOnlineCount()
      onlineAlive = status.ok
      onlineBadge.classList.toggle('is-offline', !status.ok)
      onlineText.textContent = status.ok ? `联机大厅 · ${status.online} 人在线` : '单人就绪 · 联机暂离线'
    }
    refreshOnline()
    const poll = window.setInterval(refreshOnline, 8000)

    const slideTimer = stillMotion()
      ? 0
      : window.setInterval(() => {
          if (!modalWrap.classList.contains('is-open') && !drawerWrap.classList.contains('is-open')) {
            setScene(sceneIdx + 1, false)
          }
        }, 6400)

    let checkSeq = 0
    const liveCheck = async () => {
      const v = input.value
      if (!v.trim()) {
        hint.className = 'g6-hint'
        hint.textContent = '支持中文、字母或数字；重名将自动拦截提醒'
        return
      }
      const seq = ++checkSeq
      const res = await checkNickname(v)
      if (seq !== checkSeq) return
      hint.className = `g6-hint ${res.available ? 'ok' : 'err'}`
      hint.textContent = res.message
    }
    let debounce = 0
    input.addEventListener('input', () => {
      clearTimeout(debounce)
      debounce = window.setTimeout(liveCheck, 220)
    })

    const openModal = () => {
      sfx.confirm()
      drawerWrap.classList.remove('is-open')
      modalWrap.classList.add('is-open')
      modalWrap.setAttribute('aria-hidden', 'false')
      window.setTimeout(() => input.focus(), 60)
      if (input.value.trim()) liveCheck()
    }

    const closeModal = () => {
      if (!modalWrap.classList.contains('is-open')) return
      sfx.tick()
      modalWrap.classList.remove('is-open')
      modalWrap.setAttribute('aria-hidden', 'true')
      input.blur()
    }

    const openDrawer = () => {
      sfx.confirm()
      modalWrap.classList.remove('is-open')
      drawerWrap.classList.add('is-open')
      drawerWrap.setAttribute('aria-hidden', 'false')
    }

    const closeDrawer = () => {
      if (!drawerWrap.classList.contains('is-open')) return
      sfx.tick()
      drawerWrap.classList.remove('is-open')
      drawerWrap.setAttribute('aria-hidden', 'true')
    }

    const finish = (session: GameSession) => {
      sfx.confirm()
      clearInterval(poll)
      clearInterval(slideTimer)
      if (rafId) cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('keydown', onKeyDown)
      root.classList.add('is-hidden')
      window.setTimeout(() => root.remove(), 460)
      resolve(session)
    }

    const submitOnline = async () => {
      goBtn.disabled = true
      hint.className = 'g6-hint'
      hint.textContent = '正在校验联机昵称…'
      const res = await checkNickname(input.value)
      goBtn.disabled = false
      if (!res.available) {
        hint.className = 'g6-hint err'
        hint.textContent = onlineAlive ? res.message : '联机战局暂未连接，请稍后重试或选择单人漫游'
        return
      }
      const nick = input.value.trim().replace(/\s+/g, ' ')
      try {
        localStorage.setItem('xmu-gta-nick', nick)
        localStorage.setItem('xmu-gta-spawn', selectedSpawn)
      } catch {}
      finish({ mode: 'online', nickname: nick, spawnId: selectedSpawn })
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const inInput = document.activeElement === input
      if (e.key === 'Escape') {
        if (modalWrap.classList.contains('is-open')) closeModal()
        else if (drawerWrap.classList.contains('is-open')) closeDrawer()
        return
      }
      if (inInput) {
        if (e.key === 'Enter') submitOnline()
        return
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        if (drawerWrap.classList.contains('is-open')) closeDrawer()
        else openDrawer()
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault()
        setFocus(focusIdx + 1)
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault()
        setFocus(focusIdx - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setScene(sceneIdx + 1, true)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setScene(sceneIdx - 1, true)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (focusIdx === 0) finish({ mode: 'solo', nickname: '' })
        else if (focusIdx === 1) openModal()
        else openDrawer()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    navBtns.forEach((btn, i) => {
      btn.addEventListener('mouseenter', () => setFocus(i, true))
    })
    cardBtns.forEach((btn) => {
      const i = Number(btn.dataset.idx) || 0
      btn.addEventListener('click', () => setScene(i, true))
      btn.addEventListener('mouseenter', () => setScene(i, true))
    })

    soloBtn.onclick = () => finish({ mode: 'solo', nickname: '' })
    onlineBtn.onclick = openModal
    exploreBtn.onclick = openDrawer
    ;(root.querySelector('#g6-open-drawer') as HTMLButtonElement).onclick = openDrawer
    ;(root.querySelector('#g6-drawer-close') as HTMLButtonElement).onclick = closeDrawer
    ;(root.querySelector('#g6-drawer-scrim') as HTMLDivElement).onclick = closeDrawer
    ;(root.querySelector('#g6-drawer-stay') as HTMLButtonElement).onclick = closeDrawer
    ;(root.querySelector('#g6-modal-close') as HTMLButtonElement).onclick = closeModal
    ;(root.querySelector('#g6-modal-scrim') as HTMLDivElement).onclick = closeModal
    goBtn.onclick = submitOnline

    ;(root.querySelector('#xl-random') as HTMLButtonElement).onclick = () => {
      sfx.tick()
      input.value = randomNick()
      liveCheck()
    }

    muteBtn.onclick = () => {
      const m = sfx.toggle()
      muteLbl.textContent = m ? 'SFX OFF' : 'SFX ON'
      muteBtn.classList.toggle('is-muted', m)
    }
  })
}

/** GTA 6 sleek cinematic loading screen with clip-wipe transitions, Vice glow bar, and editorial tips. */
export function showLoadingScreen(mode: 'solo' | 'online', nickname: string) {
  const el = document.createElement('div')
  el.id = 'xmu-loading'
  const slidesHtml = SCENES.map(
    (s, i) => `<div class="g6-load-slide${i === 0 ? ' is-active' : ''}" style="background-image:url('${s.url}');background-position:${s.pos}"></div>`,
  ).join('')

  el.innerHTML = `
    <div class="g6-load-slides">${slidesHtml}</div>
    <div class="g6-load-scrim"></div>
    <div class="g6-grain"></div>

    <div class="g6-load-top">
      <div class="g6-load-tag">
        <span class="g6-vi-chip">VI</span>
        <span id="g6-load-mode"></span>
      </div>
      <div class="g6-load-counter" id="g6-load-counter">01 / 06</div>
    </div>

    <div class="g6-load-bottom">
      <div class="g6-load-editorial">
        <div class="g6-load-region" id="xload-region">${SCENES[0].region}</div>
        <div class="g6-load-place" id="xload-place">${SCENES[0].title}</div>
        <div class="g6-load-tip" id="xload-tip">${SCENES[0].tip}</div>
      </div>
      <div class="g6-load-progress">
        <div class="g6-load-ring"></div>
        <div class="g6-load-meta">
          <div class="g6-load-row">
            <span id="xload-label">正在载入校园场景…</span>
            <span id="xload-pct">8%</span>
          </div>
          <div class="g6-load-track"><div class="g6-load-fill" id="xload-fill"></div></div>
        </div>
      </div>
    </div>
  `
  // Keep nickname strictly plain text via textContent regardless of upstream validation.
  ;(el.querySelector('#g6-load-mode') as HTMLSpanElement).textContent =
    mode === 'online' ? `XMU ONLINE · ${nickname}` : 'STORY MODE · 鹭岛新生'
  document.body.append(el)

  const slideEls = [...el.querySelectorAll('.g6-load-slide')] as HTMLDivElement[]
  const counterEl = el.querySelector('#g6-load-counter') as HTMLDivElement
  const regionEl = el.querySelector('#xload-region') as HTMLDivElement
  const placeEl = el.querySelector('#xload-place') as HTMLDivElement
  const tipEl = el.querySelector('#xload-tip') as HTMLDivElement
  const labelEl = el.querySelector('#xload-label') as HTMLSpanElement
  const pctEl = el.querySelector('#xload-pct') as HTMLSpanElement
  const fillEl = el.querySelector('#xload-fill') as HTMLDivElement

  let slideIdx = 0
  const slideTimer = stillMotion()
    ? 0
    : window.setInterval(() => {
        slideIdx = (slideIdx + 1) % SCENES.length
        slideEls.forEach((s, i) => s.classList.toggle('is-active', i === slideIdx))
        counterEl.textContent = `${SCENES[slideIdx].num} / 0${SCENES.length}`
        regionEl.textContent = SCENES[slideIdx].region
        placeEl.textContent = SCENES[slideIdx].title
        tipEl.textContent = SCENES[slideIdx].tip
      }, 3800)

  let bestPct = 8
  return {
    progress(pct: number, label: string) {
      bestPct = Math.max(bestPct, Math.min(100, Math.round(pct)))
      labelEl.textContent = label
      pctEl.textContent = `${bestPct}%`
      fillEl.style.width = `${bestPct}%`
    },
    done() {
      clearInterval(slideTimer)
      labelEl.textContent = '欢迎来到厦门大学'
      pctEl.textContent = '100%'
      fillEl.style.width = '100%'
      window.setTimeout(() => {
        el.classList.add('is-hidden')
        window.setTimeout(() => el.remove(), 540)
      }, 280)
    },
  }
}
