/*
 * Рантайм анимаций появления для сайта.
 * Один и тот же код работает в редакторе (предпросмотр) и в экспортированном сайте (script.js).
 * Подключается как строка (?raw), поэтому здесь нет import/export.
 *
 * Как устроено:
 * - блок с атрибутом data-anim получает анимацию, когда попадает в окно просмотра;
 * - если у блока задана пауза (stagger), текст делится на строки (data-lines),
 *   а карточки и кнопки (data-item) появляются по очереди;
 * - если пауза 0, весь блок (.blk-inner) появляется целиком.
 */
var SiteAnim = (function () {
  'use strict'

  var EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
  var SLIDE_DISTANCE = 60

  function offsetFor(direction, amount) {
    switch (direction) {
      case 'top':
        return { x: '0px', y: '-' + amount }
      case 'left':
        return { x: '-' + amount, y: '0px' }
      case 'right':
        return { x: amount, y: '0px' }
      default:
        return { x: '0px', y: amount }
    }
  }

  function keyframesFor(anim) {
    if (anim.effect === 'fade') {
      return [{ opacity: 0 }, { opacity: 1 }]
    }
    if (anim.effect === 'zoom') {
      return [
        { opacity: 0, transform: 'scale(0.88)' },
        { opacity: 1, transform: 'scale(1)' },
      ]
    }
    if (anim.effect === 'blur') {
      return [
        { opacity: 0, filter: 'blur(18px)', transform: 'scale(1.04)' },
        { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
      ]
    }
    if (anim.effect === 'mask') {
      var m = offsetFor(anim.direction, '100%')
      return [
        { transform: 'translate(' + m.x + ', ' + m.y + ')' },
        { transform: 'translate(0px, 0px)' },
      ]
    }
    var s = offsetFor(anim.direction, SLIDE_DISTANCE + 'px')
    return [
      { opacity: 0, transform: 'translate(' + s.x + ', ' + s.y + ')' },
      { opacity: 1, transform: 'translate(0px, 0px)' },
    ]
  }

  /*
   * Кадры для картинок и свободных элементов блока, которые появляются по очереди.
   * Используются отдельные свойства (translate, scale), чтобы не затирать зеркальное отражение (transform)
   * и положение, заданное мышкой.
   */
  function appearFrames(anim) {
    if (anim.effect === 'fade') {
      return [{ opacity: 0 }, { opacity: 1 }]
    }
    if (anim.effect === 'zoom') {
      return [
        { opacity: 0, scale: '0.88' },
        { opacity: 1, scale: '1' },
      ]
    }
    if (anim.effect === 'blur') {
      return [
        { opacity: 0, filter: 'blur(18px)', scale: '1.04' },
        { opacity: 1, filter: 'blur(0px)', scale: '1' },
      ]
    }
    var s = offsetFor(anim.direction, SLIDE_DISTANCE + 'px')
    return [
      { opacity: 0, translate: s.x + ' ' + s.y },
      { opacity: 1, translate: '0px 0px' },
    ]
  }

  function parseJson(text) {
    try {
      return JSON.parse(text || 'null')
    } catch (err) {
      return null
    }
  }

  function parseAnim(section) {
    return parseJson(section.getAttribute('data-anim'))
  }

  /* Делит текст на визуальные строки: слова оборачиваются в span, строки определяются по offsetTop. */
  function splitLines(el) {
    if (el.getAttribute('data-split') !== '1') {
      // Переносы строк, поставленные вручную (Shift+Enter), начинают новую строку при любой ширине
      var words = []
      var forced = []
      var segments = (el.textContent || '').split('\n')
      for (var si = 0; si < segments.length; si += 1) {
        var segmentWords = segments[si].split(/\s+/).filter(Boolean)
        for (var wi = 0; wi < segmentWords.length; wi += 1) {
          words.push(segmentWords[wi])
          forced.push(wi === 0 && si > 0)
        }
      }
      el.textContent = ''
      var spans = []
      for (var i = 0; i < words.length; i += 1) {
        var sp = document.createElement('span')
        sp.textContent = words[i]
        el.appendChild(sp)
        spans.push(sp)
        if (i < words.length - 1) el.appendChild(document.createTextNode(' '))
      }

      var lines = []
      var breaksAfter = []
      var current = ''
      var currentTop = null
      for (var j = 0; j < words.length; j += 1) {
        var top = spans[j].offsetTop
        if (currentTop !== null && (Math.abs(top - currentTop) > 2 || forced[j])) {
          lines.push(current.trim())
          breaksAfter.push(Boolean(forced[j]))
          current = ''
        }
        currentTop = top
        current += words[j] + ' '
      }
      lines.push(current.trim())
      breaksAfter.push(false)

      el.textContent = ''
      el.setAttribute('data-split', '1')
      for (var k = 0; k < lines.length; k += 1) {
        var outer = document.createElement('span')
        outer.className = 'anim-ln'
        // Помечаем строки, после которых автор поставил перенос вручную (редактор отличает их от обычных переносов по ширине)
        if (breaksAfter[k]) outer.setAttribute('data-br', '1')
        outer.style.display = 'block'
        var inner = document.createElement('span')
        inner.style.display = 'block'
        inner.textContent = lines[k] || '\u200b'
        outer.appendChild(inner)
        el.appendChild(outer)
      }
    }

    var outers = el.querySelectorAll('.anim-ln')
    var result = []
    for (var n = 0; n < outers.length; n += 1) {
      result.push({ outer: outers[n], inner: outers[n].firstElementChild })
    }
    return result
  }

  /*
   * Готовит анимацию: элемент сразу становится в начальное состояние (на паузе), потом play() запускает.
   */
  function prepare(section, anim) {
    var duration = Math.max(50, Number(anim.duration) || 700)
    var delay = Math.max(0, Number(anim.delay) || 0)
    var stagger = Math.max(0, Number(anim.stagger) || 0)
    var frames = keyframesFor(anim)
    var animations = []
    var cleanups = []
    var totalTime = duration

    function add(node, extraDelay, customFrames, customDuration) {
      var nodeDuration = customDuration || duration
      var startDelay = delay + extraDelay
      if (startDelay + nodeDuration > totalTime) totalTime = startDelay + nodeDuration
      var a = node.animate(customFrames || frames, {
        duration: nodeDuration,
        delay: startDelay,
        easing: EASING,
        fill: 'both',
      })
      a.pause()
      animations.push(a)
    }

    // Эффект блока применяется, только если он задан. Без него блок может быть анимирован только своими элементами.
    var blockAnimated = !!anim.effect && anim.effect !== 'none'
    var inner = section.querySelector('.blk-inner') || section
    var targets = []
    if (blockAnimated && stagger > 0) {
      var step = 0
      var nodes = section.querySelectorAll('[data-lines], [data-item]')
      for (var i = 0; i < nodes.length; i += 1) {
        var node = nodes[i]
        // У части со своей анимацией она запустится отдельно ниже
        if (node.hasAttribute('data-eanim')) continue
        if (node.hasAttribute('data-lines')) {
          var lines = splitLines(node)
          for (var l = 0; l < lines.length; l += 1) {
            targets.push({ node: lines[l].inner, outer: lines[l].outer, step: step })
            step += 1
          }
        } else {
          targets.push({ node: node, outer: null, step: step })
          step += 1
        }
      }
    }

    if (blockAnimated && targets.length > 0) {
      targets.forEach(function (t) {
        if (anim.effect === 'mask' && t.outer) {
          t.outer.style.overflow = 'hidden'
          cleanups.push(function () {
            t.outer.style.overflow = ''
          })
        }
        add(t.node, t.step * stagger)
      })
    } else if (blockAnimated) {
      if (anim.effect === 'mask') {
        inner.style.clipPath = 'inset(0)'
        cleanups.push(function () {
          inner.style.clipPath = ''
        })
      }
      add(inner, 0)
    }

    // Свободные элементы и встроенные части со своей анимацией (data-eanim): у каждого свои эффект, время и задержка.
    var elementNodes = section.querySelectorAll('[data-eanim]')
    for (var e = 0; e < elementNodes.length; e += 1) {
      var elementHolder = elementNodes[e]
      var elementAnim = parseJson(elementHolder.getAttribute('data-eanim'))
      if (!elementAnim || !elementAnim.effect || elementAnim.effect === 'none') continue
      // У свободного элемента (.blk-el) анимируем внутренний тег, чтобы не затереть зеркальное отражение и сдвиг;
      // у встроенного (заголовок, абзац, кнопка, картинка) — сам тег через transform, не трогая сдвиги translate/scale.
      var isFreeEl = elementHolder.classList.contains('blk-el')
      var animTarget = isFreeEl ? elementHolder.firstElementChild || elementHolder : elementHolder
      var animFrames = isFreeEl ? appearFrames(elementAnim) : keyframesFor(elementAnim)
      add(
        animTarget,
        Math.max(0, Number(elementAnim.delay) || 0),
        animFrames,
        Math.max(100, Number(elementAnim.duration) || 800),
      )
    }

    // Картинки-слои и элементы с галочкой «Появляется по очереди» (data-appear):
    // если у блока выбран эффект, берём его; если у блока «Нет» — мягкий выезд снизу.
    var appearNodes = section.querySelectorAll('[data-appear]')
    if (appearNodes.length > 0) {
      var appearKeyframes = appearFrames(blockAnimated ? anim : { effect: 'slide', direction: 'bottom' })
      for (var q = 0; q < appearNodes.length; q += 1) {
        var holder = appearNodes[q]
        var appearDelay = Math.max(0, Number(holder.getAttribute('data-appear')) || 0)
        add(holder.firstElementChild || holder, appearDelay, appearKeyframes)
      }
    }

    section.style.visibility = ''

    var played = false
    function runCleanups() {
      cleanups.forEach(function (fn) {
        fn()
      })
      cleanups = []
    }

    return {
      play: function () {
        if (played) return
        played = true
        var pending = animations.length
        if (pending === 0) {
          runCleanups()
          return
        }
        animations.forEach(function (a) {
          a.onfinish = function () {
            a.cancel()
            pending -= 1
            if (pending === 0) runCleanups()
          }
          a.play()
        })
      },
      seek: function (progress) {
        var clamped = Math.max(0, Math.min(1, progress))
        var time = clamped * totalTime
        animations.forEach(function (a) {
          a.pause()
          a.currentTime = time
        })
      },
      cancel: function () {
        animations.forEach(function (a) {
          a.cancel()
        })
        runCleanups()
      },
    }
  }

  /*
   * Запускает анимации всех блоков внутри root (document или shadowRoot).
   * scrollRoot — прокручиваемый контейнер (для редактора), null — окно браузера.
   * Возвращает { destroy } — отключает наблюдение и отменяет анимации.
   */
  /*
   * Высота «экрана» для блоков «на весь экран» и для прилипающих блоков.
   * В редакторе — высота выбранного пресета (--device-screen-h на .device, напр. 768 для ноутбука 13–14),
   * а не высота окна конструктора (иначе экран «вытягивается» выше пресета).
   * На готовом сайте --screen-h не задаётся → 100svh.
   */
  function setupPinned(root, scrollRoot) {
    var pinned = Array.prototype.slice.call(root.querySelectorAll('.blk.is-pinned'))
    var site = scrollRoot ? root.querySelector('.site') : null
    if (!pinned.length && !site) return function () {}

    function deviceScreenHeight() {
      if (!scrollRoot) return 0
      var device = scrollRoot.querySelector('.device')
      if (!device) return 0
      var raw = window.getComputedStyle(device).getPropertyValue('--device-screen-h').trim()
      var value = parseFloat(raw)
      return value > 0 ? value : 0
    }

    function update() {
      var viewport = scrollRoot ? deviceScreenHeight() || scrollRoot.clientHeight : window.innerHeight
      if (site) site.style.setProperty('--screen-h', viewport + 'px')
      pinned.forEach(function (el) {
        // Высокий блок прилипает так, чтобы его нижняя часть успела показаться,
        // прежде чем следующий блок его накроет.
        var top = Math.min(0, viewport - el.offsetHeight)
        el.style.top = top + 'px'
      })
    }

    update()
    var resizeObserver = null
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(update)
      pinned.forEach(function (el) { resizeObserver.observe(el) })
      if (scrollRoot) resizeObserver.observe(scrollRoot)
    }
    window.addEventListener('resize', update)

    return function () {
      if (resizeObserver) resizeObserver.disconnect()
      window.removeEventListener('resize', update)
    }
  }

  /*
   * Параллакс: картинка в рамке .is-parallax больше рамки на запас --over и сдвигается при прокрутке,
   * поэтому кажется, что она отстаёт от страницы (как закреплённый фон), и появляется ощущение глубины.
   */
  function setupParallax(root, scrollRoot) {
    var frames = Array.prototype.slice.call(root.querySelectorAll('.image-frame.is-parallax'))
    if (!frames.length) return function () {}

    var scroller = scrollRoot || window
    var waiting = false

    function update() {
      waiting = false
      var viewport = scrollRoot ? scrollRoot.clientHeight : window.innerHeight
      var viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0
      frames.forEach(function (frame) {
        var img = frame.querySelector('img, .image-placeholder')
        if (!img) return
        var rect = frame.getBoundingClientRect()
        var center = rect.top - viewportTop + rect.height / 2

        // Рамка проезжает экран от нижнего края до верхнего: это путь в travel пикселей от центра экрана.
        // Картинка отстаёт от страницы на долю power: 0 — едет вместе со страницей, 1 — стоит на месте.
        var power = Number(frame.getAttribute('data-power'))
        if (!isFinite(power)) power = 40
        var share = Math.max(0, Math.min(1, power / 100))
        var travel = viewport / 2 + rect.height / 2

        // Запас картинки за краями рамки, чтобы при сдвиге не показывались пустые поля.
        var over = share * travel
        if (Math.abs((frame._over || 0) - over) > 0.5) {
          frame._over = over
          frame.style.setProperty('--over', over.toFixed(1) + 'px')
        }

        var distance = Math.max(-travel, Math.min(travel, center - viewport / 2)) * share
        var direction = frame.getAttribute('data-parallax') || 'down'
        var move = ''
        if (direction === 'down') move = 'translateY(' + (-distance).toFixed(1) + 'px)'
        else if (direction === 'up') move = 'translateY(' + distance.toFixed(1) + 'px)'
        else if (direction === 'right') move = 'translateX(' + (-distance).toFixed(1) + 'px)'
        else if (direction === 'left') move = 'translateX(' + distance.toFixed(1) + 'px)'
        img.style.transform = move
      })
    }

    function request() {
      if (waiting) return
      waiting = true
      requestAnimationFrame(update)
    }

    update()
    scroller.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)

    return function () {
      scroller.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }

  /* Отдельные слои-картинки с разной скоростью параллакса внутри блока */
  function setupLayers(root, scrollRoot) {
    var layers = Array.prototype.slice.call(root.querySelectorAll('.blk-layer'))
    if (!layers.length) return function () {}

    var scroller = scrollRoot || window
    var waiting = false

    function update() {
      waiting = false
      var viewport = scrollRoot ? scrollRoot.clientHeight : window.innerHeight
      var viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0
      layers.forEach(function (layer) {
        var section = layer.closest('[data-block-id]')
        if (!section) return
        var speed = Number(layer.getAttribute('data-layer-speed'))
        var flip = layer.getAttribute('data-flip') || ''
        if (!isFinite(speed) || speed === 0) {
          layer.style.transform = flip
          return
        }
        var rect = section.getBoundingClientRect()
        var top = rect.top - viewportTop
        // Закреплённый блок стоит на месте, а следующий наезжает на него.
        // Считаем так, будто блок едет вместе со страницей, поэтому слой может «уезжать» вверх.
        if (section.classList.contains('is-pinned') && section.nextElementSibling) {
          var overlap = rect.bottom - section.nextElementSibling.getBoundingClientRect().top
          if (overlap > 0) top -= overlap
        }
        var center = top + rect.height / 2
        var shift = ((center - viewport / 2) * speed) / 100
        layer.style.transform = 'translateY(' + (-shift).toFixed(1) + 'px)' + (flip ? ' ' + flip : '')
      })
    }

    function request() {
      if (waiting) return
      waiting = true
      requestAnimationFrame(update)
    }

    update()
    scroller.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)

    return function () {
      scroller.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }

  /* Приближение картинки (zoom) и проявление из размытия (blur) при прокрутке */
  function setupImageEffects(root, scrollRoot) {
    var nodes = Array.prototype.slice.call(root.querySelectorAll('[data-img-effect]'))
    if (!nodes.length) return function () {}

    var scroller = scrollRoot || window
    var waiting = false

    function update() {
      waiting = false
      var viewport = scrollRoot ? scrollRoot.clientHeight : window.innerHeight
      var viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0
      nodes.forEach(function (box) {
        var img = box.querySelector('img, .image-placeholder')
        if (!img) return
        var effect = box.getAttribute('data-img-effect')
        var rect = box.getBoundingClientRect()
        var top = rect.top - viewportTop
        // 0 — блок только входит снизу, 1 — блок ушёл выше середины экрана
        var progress = (viewport - top) / (viewport + rect.height * 0.6)
        progress = Math.max(0, Math.min(1, progress))

        if (effect === 'zoom') {
          var scale = 1 + progress * 0.2
          img.style.scale = scale.toFixed(4)
          img.style.filter = ''
        } else if (effect === 'blur') {
          var sharp = Math.max(0, Math.min(1, (viewport * 0.95 - top) / (viewport * 0.65)))
          var blurPx = (1 - sharp) * 18
          img.style.filter = blurPx > 0.2 ? 'blur(' + blurPx.toFixed(1) + 'px)' : ''
          img.style.scale = (1 + (1 - sharp) * 0.06).toFixed(4)
        }
      })
    }

    function request() {
      if (waiting) return
      waiting = true
      requestAnimationFrame(update)
    }

    update()
    scroller.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)

    return function () {
      scroller.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }

  /* Плавный переход цвета фона страницы между экранами */
  function setupSmoothBg(root, scrollRoot) {
    var site = root.querySelector('.site[data-smooth-bg="1"]')
    if (!site) return function () {}
    var blocks = Array.prototype.slice.call(root.querySelectorAll('.blk:not(.blk-menu)'))
    if (!blocks.length) return function () {}

    var scroller = scrollRoot || window
    var waiting = false

    function update() {
      waiting = false
      var viewport = scrollRoot ? scrollRoot.clientHeight : window.innerHeight
      var viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0
      var mid = viewport / 2
      var best = null
      var bestDist = Infinity

      blocks.forEach(function (blk) {
        if (blk.offsetHeight === 0) return
        var rect = blk.getBoundingClientRect()
        var center = rect.top - viewportTop + rect.height / 2
        var dist = Math.abs(center - mid)
        if (dist < bestDist) {
          bestDist = dist
          best = blk
        }
      })

      if (best) {
        var bg = best.getAttribute('data-bg')
        if (bg) site.style.backgroundColor = bg
        site.setAttribute('data-active-dark', best.getAttribute('data-dark') || '0')
      }
    }

    function request() {
      if (waiting) return
      waiting = true
      requestAnimationFrame(update)
    }

    update()
    scroller.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)

    return function () {
      scroller.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }

  /* Закреплённая шапка меняет цвет текста на белый/тёмный по фону экрана под ней */
  function setupStickyMenu(root, scrollRoot) {
    var menu = root.querySelector('.blk-menu.is-sticky[data-auto-contrast="1"]')
    if (!menu) return function () {}
    var blocks = Array.prototype.slice.call(root.querySelectorAll('.blk:not(.blk-menu)'))
    if (!blocks.length) return function () {}
    var site = root.querySelector('.site')

    var scroller = scrollRoot || window
    var waiting = false

    function update() {
      waiting = false
      var menuRect = menu.getBoundingClientRect()
      var probeY = menuRect.top + menuRect.height / 2
      var under = null

      for (var i = 0; i < blocks.length; i += 1) {
        var blk = blocks[i]
        if (blk.offsetHeight === 0) continue
        var rect = blk.getBoundingClientRect()
        if (rect.top <= probeY && rect.bottom >= probeY) {
          under = blk
        }
      }
      if (!under) under = blocks[0]

      var isDark = under.getAttribute('data-dark') === '1'
      if (
        site &&
        site.getAttribute('data-smooth-bg') === '1' &&
        !under.classList.contains('is-cover') &&
        !under.classList.contains('has-blk-bg')
      ) {
        isDark = site.getAttribute('data-active-dark') === '1'
      }

      menu.classList.toggle('is-on-dark', isDark)
      menu.classList.toggle('is-on-light', !isDark)
    }

    function request() {
      if (waiting) return
      waiting = true
      requestAnimationFrame(update)
    }

    update()
    scroller.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)

    return function () {
      scroller.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }

  /* Плавная инерционная прокрутка колёсиком */
  function setupSmoothScroll(root, scrollRoot) {
    var site = root.querySelector('.site[data-smooth-scroll="1"]')
    if (!site) return function () {}

    var target = scrollRoot || window
    var currentY = scrollRoot ? scrollRoot.scrollTop : window.scrollY
    var targetY = currentY
    var rafId = 0

    function maxScroll() {
      if (scrollRoot) return Math.max(0, scrollRoot.scrollHeight - scrollRoot.clientHeight)
      return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    }

    function readScroll() {
      return scrollRoot ? scrollRoot.scrollTop : window.scrollY
    }

    function writeScroll(y) {
      if (scrollRoot) scrollRoot.scrollTop = y
      else window.scrollTo(0, y)
    }

    function tick() {
      var diff = targetY - currentY
      if (Math.abs(diff) < 0.5) {
        currentY = targetY
        writeScroll(currentY)
        rafId = 0
        return
      }
      currentY += diff * 0.1
      writeScroll(currentY)
      rafId = requestAnimationFrame(tick)
    }

    function onWheel(event) {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      event.preventDefault()
      var actual = readScroll()
      if (Math.abs(actual - currentY) > 4) {
        currentY = actual
        targetY = actual
      }
      targetY = Math.max(0, Math.min(maxScroll(), targetY + event.deltaY))
      if (!rafId) rafId = requestAnimationFrame(tick)
    }

    target.addEventListener('wheel', onWheel, { passive: false })

    return function () {
      target.removeEventListener('wheel', onWheel)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }

  /* График дорисовывается, когда блок попадает в экран. */
  function setupCharts(root, scrollRoot, reduce) {
    var charts = Array.prototype.slice.call(root.querySelectorAll('[data-chart-animate="1"]'))
    if (!charts.length) return function () {}
    if (reduce) {
      charts.forEach(function (chart) { chart.classList.add('is-chart-on') })
      return function () {}
    }
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-chart-on')
          observer.unobserve(entry.target)
        })
      },
      { root: scrollRoot || null, rootMargin: '0px 0px -8% 0px', threshold: 0.15 },
    )
    charts.forEach(function (chart) { observer.observe(chart) })
    return function () { observer.disconnect() }
  }

  function init(root, scrollRoot) {
    var stopPinned = setupPinned(root, scrollRoot)
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    var stopParallax = reduce ? function () {} : setupParallax(root, scrollRoot)
    var stopLayers = reduce ? function () {} : setupLayers(root, scrollRoot)
    var stopImgEffects = reduce ? function () {} : setupImageEffects(root, scrollRoot)
    var stopSmoothBg = setupSmoothBg(root, scrollRoot)
    var stopStickyMenu = setupStickyMenu(root, scrollRoot)
    var stopSmoothScroll = reduce ? function () {} : setupSmoothScroll(root, scrollRoot)
    var stopCharts = setupCharts(root, scrollRoot, reduce)

    var sections = Array.prototype.slice.call(root.querySelectorAll('[data-anim]'))
    // Блок анимируем, если у него задан эффект или хотя бы один его элемент имеет свою анимацию
    var animated = sections.filter(function (section) {
      var anim = parseAnim(section)
      if (!anim || reduce) return false
      var blockHasEffect = !!anim.effect && anim.effect !== 'none'
      return blockHasEffect || !!section.querySelector('[data-eanim], [data-appear]')
    })
    var handles = []
    var scrollAnims = []
    var scrollAnimListener = null
    var pendingCleanups = []
    var destroyed = false

    function whenVisible(run) {
      if (destroyed) return
      var start = function () {
        if (destroyed) return
        requestAnimationFrame(function () {
          if (!destroyed) run()
        })
      }
      if (document.visibilityState !== 'hidden') {
        start()
        return
      }
      var onVis = function () {
        if (document.visibilityState === 'hidden') return
        document.removeEventListener('visibilitychange', onVis)
        start()
      }
      document.addEventListener('visibilitychange', onVis)
      pendingCleanups.push(function () {
        document.removeEventListener('visibilitychange', onVis)
      })
    }

    animated.forEach(function (section) {
      section.style.visibility = 'hidden'
    })

    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()
    ready.then(function () {
      if (destroyed) return
      animated.forEach(function (section) {
        var anim = parseAnim(section)
        var controller
        try {
          controller = prepare(section, anim)
        } catch (err) {
          section.style.visibility = ''
          return
        }

        if (anim.trigger === 'scroll') {
          scrollAnims.push({ section: section, controller: controller })
          return
        }

        var observer = new IntersectionObserver(
          function (entries) {
            if (entries.some(function (e) { return e.isIntersecting })) {
              observer.disconnect()
              whenVisible(function () {
                controller.play()
              })
            }
          },
          { root: scrollRoot || null, rootMargin: '0px 0px -12% 0px', threshold: 0 },
        )
        observer.observe(section)
        handles.push({ observer: observer, controller: controller })
      })

      if (scrollAnims.length) {
        var scroller = scrollRoot || window
        var waiting = false
        var updateScrollAnims = function () {
          waiting = false
          var viewport = scrollRoot ? scrollRoot.clientHeight : window.innerHeight
          var viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top : 0
          scrollAnims.forEach(function (item) {
            var rect = item.section.getBoundingClientRect()
            var top = rect.top - viewportTop
            // 0 — блок у нижнего края экрана, 1 — блок доехал до верхней трети экрана
            var start = viewport * 0.95
            var end = viewport * 0.25
            var progress = (start - top) / (start - end)
            item.controller.seek(progress)
          })
        }
        var requestScrollAnims = function () {
          if (waiting) return
          waiting = true
          requestAnimationFrame(updateScrollAnims)
        }
        updateScrollAnims()
        scroller.addEventListener('scroll', requestScrollAnims, { passive: true })
        window.addEventListener('resize', requestScrollAnims)
        scrollAnimListener = function () {
          scroller.removeEventListener('scroll', requestScrollAnims)
          window.removeEventListener('resize', requestScrollAnims)
        }
      }
    })

    return {
      destroy: function () {
        destroyed = true
        stopPinned()
        stopParallax()
        stopLayers()
        stopImgEffects()
        stopSmoothBg()
        stopStickyMenu()
        stopSmoothScroll()
        stopCharts()
        if (scrollAnimListener) scrollAnimListener()
        pendingCleanups.forEach(function (fn) { fn() })
        pendingCleanups = []
        handles.forEach(function (h) {
          h.observer.disconnect()
          h.controller.cancel()
        })
        scrollAnims.forEach(function (item) {
          item.controller.cancel()
        })
        handles = []
        scrollAnims = []
      },
    }
  }

  return { init: init }
})()


/*
 * Открытие картинок галереи крупно. Подключается только в готовом сайте (в редакторе клик выбирает блок).
 * Работает для сеток с атрибутом data-lightbox: стрелки, Esc, клик по фону.
 */
var GalleryLightbox = (function () {
  function init(root) {
    var overlay = null
    var pictures = []
    var index = 0

    function close() {
      if (!overlay) return
      overlay.remove()
      overlay = null
      document.removeEventListener('keydown', onKey)
    }

    function show(step) {
      index = (index + step + pictures.length) % pictures.length
      var img = overlay.querySelector('img')
      img.src = pictures[index].src
      img.alt = pictures[index].alt
    }

    function onKey(event) {
      if (event.key === 'Escape') close()
      else if (event.key === 'ArrowLeft') show(-1)
      else if (event.key === 'ArrowRight') show(1)
    }

    function makeButton(className, label, text, handler) {
      var button = document.createElement('button')
      button.type = 'button'
      button.className = className
      button.setAttribute('aria-label', label)
      button.textContent = text
      button.addEventListener('click', function (event) {
        event.stopPropagation()
        handler()
      })
      return button
    }

    function open(grid, start) {
      pictures = Array.prototype.slice.call(grid.querySelectorAll('img'))
      index = start
      close()

      overlay = document.createElement('div')
      overlay.className = 'lightbox'
      overlay.setAttribute('role', 'dialog')
      overlay.setAttribute('aria-modal', 'true')
      var img = document.createElement('img')
      overlay.appendChild(img)
      overlay.appendChild(makeButton('lightbox-close', 'Закрыть', '×', close))
      if (pictures.length > 1) {
        overlay.appendChild(makeButton('lightbox-prev', 'Предыдущая', '‹', function () { show(-1) }))
        overlay.appendChild(makeButton('lightbox-next', 'Следующая', '›', function () { show(1) }))
      }
      overlay.addEventListener('click', close)
      img.addEventListener('click', function (event) { event.stopPropagation() })
      document.body.appendChild(overlay)
      document.addEventListener('keydown', onKey)
      show(0)
    }

    root.addEventListener('click', function (event) {
      var img = event.target.closest ? event.target.closest('.gallery-grid[data-lightbox] img') : null
      if (!img) return
      var grid = img.closest('.gallery-grid')
      open(grid, Array.prototype.indexOf.call(grid.querySelectorAll('img'), img))
    })
  }

  return { init: init }
})()


/*
 * Панель управления для видео-элементов (.blk-el-video).
 * Подключается и в редакторе, и в готовом сайте.
 * Каждая кнопка (плей/пауза, перемотка, громкость, на весь экран) работает, только если добавлена в разметку.
 */
var VideoControls = (function () {
  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00'
    var total = Math.floor(sec)
    var m = Math.floor(total / 60)
    var s = total % 60
    return m + ':' + (s < 10 ? '0' : '') + s
  }

  function isMoveMode(wrap) {
    var site = wrap.closest ? wrap.closest('.site') : null
    return !!(site && site.classList.contains('is-move-mode'))
  }

  function bindOne(wrap) {
    if (wrap.getAttribute('data-vid-bound') === '1') return
    var video = wrap.querySelector('video')
    if (!video) return
    wrap.setAttribute('data-vid-bound', '1')

    var playBtn = wrap.querySelector('[data-vid-play]')
    var seek = wrap.querySelector('[data-vid-seek]')
    var timeEl = wrap.querySelector('[data-vid-time]')
    var muteBtn = wrap.querySelector('[data-vid-mute]')
    var vol = wrap.querySelector('[data-vid-vol]')
    var fsBtn = wrap.querySelector('[data-vid-fs]')

    function syncPlay() {
      if (!playBtn) return
      var paused = video.paused || video.ended
      playBtn.textContent = paused ? '▶' : '⏸'
      playBtn.setAttribute('aria-label', paused ? 'Воспроизвести' : 'Пауза')
      playBtn.title = paused ? 'Воспроизвести' : 'Пауза'
    }

    function syncTime() {
      if (seek && isFinite(video.duration) && video.duration > 0) {
        seek.value = String((video.currentTime / video.duration) * 100)
      }
      if (timeEl) {
        timeEl.textContent = formatTime(video.currentTime)
      }
    }

    function syncVolume() {
      var muted = video.muted || video.volume === 0
      if (muteBtn) {
        muteBtn.textContent = muted ? '🔇' : '🔊'
        muteBtn.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук')
        muteBtn.title = muted ? 'Включить звук' : 'Выключить звук'
      }
      if (vol) {
        vol.value = muted ? '0' : String(video.volume)
      }
    }

    video.addEventListener('play', syncPlay)
    video.addEventListener('pause', syncPlay)
    video.addEventListener('ended', syncPlay)
    video.addEventListener('timeupdate', syncTime)
    video.addEventListener('loadedmetadata', syncTime)
    video.addEventListener('volumechange', syncVolume)

    if (playBtn) {
      playBtn.addEventListener('click', function (event) {
        if (isMoveMode(wrap)) return
        event.stopPropagation()
        if (video.paused || video.ended) {
          var p = video.play()
          if (p && typeof p.catch === 'function') p.catch(function () {})
        } else {
          video.pause()
        }
      })
    }

    if (seek) {
      seek.addEventListener('pointerdown', function (event) {
        if (!isMoveMode(wrap)) event.stopPropagation()
      })
      seek.addEventListener('click', function (event) {
        if (!isMoveMode(wrap)) event.stopPropagation()
      })
      seek.addEventListener('input', function () {
        if (isMoveMode(wrap)) return
        if (isFinite(video.duration) && video.duration > 0) {
          video.currentTime = (Number(seek.value) / 100) * video.duration
        }
      })
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', function (event) {
        if (isMoveMode(wrap)) return
        event.stopPropagation()
        if (video.muted || video.volume === 0) {
          video.muted = false
          if (video.volume === 0) video.volume = 1
        } else {
          video.muted = true
        }
      })
    }

    if (vol) {
      vol.addEventListener('pointerdown', function (event) {
        if (!isMoveMode(wrap)) event.stopPropagation()
      })
      vol.addEventListener('click', function (event) {
        if (!isMoveMode(wrap)) event.stopPropagation()
      })
      vol.addEventListener('input', function () {
        if (isMoveMode(wrap)) return
        var v = Number(vol.value)
        video.volume = isFinite(v) ? Math.min(1, Math.max(0, v)) : 1
        video.muted = video.volume === 0
      })
    }

    if (fsBtn) {
      fsBtn.addEventListener('click', function (event) {
        if (isMoveMode(wrap)) return
        event.stopPropagation()
        if (document.fullscreenElement === wrap || document.fullscreenElement === video) {
          if (document.exitFullscreen) document.exitFullscreen()
        } else if (wrap.requestFullscreen) {
          wrap.requestFullscreen()
        } else if (video.requestFullscreen) {
          video.requestFullscreen()
        }
      })
    }

    syncPlay()
    syncTime()
    syncVolume()

    if (video.hasAttribute('autoplay') && video.paused) {
      var auto = video.play()
      if (auto && typeof auto.catch === 'function') auto.catch(function () {})
    }
  }

  function init(root) {
    if (!root || !root.querySelectorAll) return
    var items = root.querySelectorAll('.blk-el-video')
    for (var i = 0; i < items.length; i += 1) {
      bindOne(items[i])
    }
    var bgVideos = root.querySelectorAll('.blk-bg video')
    for (var j = 0; j < bgVideos.length; j += 1) {
      var bgv = bgVideos[j]
      if (bgv.hasAttribute('autoplay') && bgv.paused) {
        var p = bgv.play()
        if (p && typeof p.catch === 'function') p.catch(function () {})
      }
    }
  }

  return { init: init }
})()


/*
 * Переключение страниц многостраничного сайта / курса без перезагрузки (SPA).
 * Реагирует на ссылки вида href="#page:<id>", обновляет адрес (#page:<id>) для кнопок Назад/Вперёд в браузере,
 * ставит на паузу видео со скрытой страницы и заново запускает анимации на открытой странице.
 */
var PageRouter = (function () {
  var PREFIX = '#page:'

  function init(root) {
    if (!root || !root.querySelectorAll) return
    var pages = Array.prototype.slice.call(root.querySelectorAll('.site-page[data-page-id]'))
    if (pages.length < 2) return

    var animHandle = null

    function findPage(id) {
      for (var i = 0; i < pages.length; i += 1) {
        if (pages[i].getAttribute('data-page-id') === id) return pages[i]
      }
      return null
    }

    function pauseVideos(container) {
      var vids = container.querySelectorAll('video')
      for (var i = 0; i < vids.length; i += 1) {
        try {
          vids[i].pause()
        } catch (e) {}
      }
    }

    function playAutoVideos(container) {
      var vids = container.querySelectorAll('video[autoplay]')
      for (var i = 0; i < vids.length; i += 1) {
        try {
          var p = vids[i].play()
          if (p && typeof p.catch === 'function') p.catch(function () {})
        } catch (e) {}
      }
    }

    function showPage(id, pushHistory) {
      var target = findPage(id) || pages[0]
      if (!target) return
      var targetId = target.getAttribute('data-page-id') || ''

      for (var i = 0; i < pages.length; i += 1) {
        var page = pages[i]
        var active = page === target
        if (!active && page.classList.contains('is-active-page')) {
          pauseVideos(page)
        }
        page.classList.toggle('is-active-page', active)
      }

      if (animHandle && typeof animHandle.destroy === 'function') {
        animHandle.destroy()
        animHandle = null
      }
      if (typeof SiteAnim !== 'undefined' && SiteAnim && typeof SiteAnim.init === 'function') {
        animHandle = SiteAnim.init(target, null)
      }
      if (typeof VideoControls !== 'undefined' && VideoControls && typeof VideoControls.init === 'function') {
        VideoControls.init(target)
      }
      playAutoVideos(target)

      window.scrollTo(0, 0)

      if (pushHistory && targetId) {
        var nextHash = PREFIX + targetId
        if (window.location.hash !== nextHash) {
          try {
            window.history.pushState({ pageId: targetId }, '', nextHash)
          } catch (e) {
            window.location.hash = nextHash
          }
        }
      }
    }

    function idFromHash() {
      var hash = window.location.hash || ''
      if (hash.indexOf(PREFIX) === 0) return hash.slice(PREFIX.length)
      return ''
    }

    root.addEventListener('click', function (event) {
      var target = event.target
      var el = target && target.nodeType === 1 ? target : target && target.parentElement
      var link = el && el.closest ? el.closest('a[href]') : null
      if (!link) return
      var href = link.getAttribute('href') || ''
      if (href.indexOf(PREFIX) !== 0) return
      event.preventDefault()
      showPage(href.slice(PREFIX.length), true)
    })

    window.addEventListener('hashchange', function () {
      showPage(idFromHash(), false)
    })

    window.addEventListener('popstate', function () {
      showPage(idFromHash(), false)
    })

    showPage(idFromHash(), false)
  }

  return { init: init }
})()


GalleryLightbox.init(document);
PageRouter.init(document);
