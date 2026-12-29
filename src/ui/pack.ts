import { atRefuge } from '../game/campaign'
import { camp, distance, type Expedition } from '../game/expedition'
import { packAction, packView } from '../rpg/survival'

const sections = ['Condition', 'Inventory', 'Craft', 'Skills'] as const
type Section = (typeof sections)[number]
const percent = (value: number) => Math.round(value) + '%'
const mass = (value: number) => Number(value.toFixed(2)) + ' kg'

function node<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = '') {
  const item = document.createElement(tag)
  item.className = name
  item.textContent = text
  return item
}

function stats(name: string, status: string, values: [string, number][]) {
  const group = node('section', 'condition')
  const head = node('h3', '', name)
  head.append(node('span', '', status))
  group.append(head)
  for (const [label, value] of values) {
    const row = node('div', 'stat')
    const meter = node('meter', '')
    meter.max = 100
    meter.value = Math.round(value)
    meter.setAttribute('aria-label', name + ' ' + label)
    const negative = label === 'Fear' || label === 'Hunger'
    row.classList.toggle('low', negative ? value >= 60 : value < 35)
    row.append(node('span', '', label), meter, node('b', '', percent(value)))
    group.append(row)
  }
  return group
}

export function fieldPack(game: Expedition, body: HTMLElement) {
  const s = game.state
  const r = s.rpg
  const campOpen =
    atRefuge(s) ||
    (game.stage === 10 && distance(s.mara, camp) < 5) ||
    (game.stage === 16 && game.canReach())
  const tabs = node('div', 'pack-tabs')
  tabs.setAttribute('role', 'group')
  tabs.setAttribute('aria-label', 'Field pack pages')
  const contents = node('div', 'pack-content')
  const feedback = node('div', 'pack-feedback')
  feedback.setAttribute('role', 'status')
  const report = node('div', 'pack-report')
  body.append(report, tabs, feedback, contents)

  const render = (section: Section, response = '') => {
    const view = packView(s, campOpen)
    report.replaceChildren(
      node('span', '', campOpen ? 'At camp' : 'On the trail'),
      node('span', '', mass(view.weight) + ' / ' + mass(view.capacity)),
      node('strong', '', r.marks + (r.marks === 1 ? ' trail mark' : ' trail marks')),
    )
    feedback.textContent = response
    contents.replaceChildren()
    contents.scrollTop = 0
    for (const tab of tabs.children)
      tab.setAttribute('aria-pressed', String(tab.textContent === section))
    if (section === 'Inventory') {
      const list = node('div', 'gear-list')
      for (const item of view.items) {
        const line = node('div', 'gear-line')
        line.append(
          node('strong', '', item.name),
          node('span', '', 'Qty ' + item.count),
          node('b', '', item.weight ? mass(item.weight) : 'External'),
        )
        list.append(line)
      }
      contents.append(list)
      return
    }
    if (section === 'Condition') {
      const both = node('div', 'pack-grid')
      const condition = r.injury === 'none' ? 'No injury' : 'Injured ' + r.injury
      const paw =
        s.stage === 0 ? 'Check paw' : !s.bandaged ? 'Cut paw' : r.kiteHealth < 80 ? 'Hurt' : 'Bandaged'
      both.append(
        stats('Mara', condition, [
          ['Health', r.health],
          ['Warmth', s.warmth],
          ['Stamina', s.energy],
          ['Hunger', r.hunger],
          ['Morale', r.morale],
        ]),
        stats('Kite', paw, [
          ['Health', r.kiteHealth],
          ['Stamina', r.kiteStamina],
          ['Trust', s.trust],
          ['Fear', r.fear],
          ['Scent', r.focus],
        ]),
      )
      contents.append(both)
    }
    if (section === 'Skills')
      contents.append(
        node(
          'p',
          '',
          'Spend one trail mark per rank. Earn more by caring for Kite and exploring the trail.',
        ),
      )
    if (section === 'Craft' && !campOpen)
      contents.append(node('p', '', 'Reach a camp, fire or refuge to craft supplies.'))
    const actions = node('div', 'pack-grid pack-actions')
    const addAction = (
      id: string,
      label: string,
      description: string,
      disabled: string,
      run: () => string,
    ) => {
      const button = node('button', 'pack-action')
      button.type = 'button'
      button.disabled = !!disabled
      button.dataset.action = id
      button.append(node('strong', '', label), node('span', '', description))
      if (disabled) button.append(node('small', '', disabled))
      button.onclick = () => {
        const scroll = contents.scrollTop
        const message = run()
        game.save()
        render(section, message)
        const next = [...actionsForPage()].find((btn) => btn.dataset.action === id && !btn.disabled)
        const focus = next ?? tabs.querySelector<HTMLButtonElement>('[aria-pressed=true]')
        contents.scrollTop = scroll
        focus?.focus({ preventScroll: true })
        next?.scrollIntoView({ block: 'nearest' })
      }
      actions.append(button)
    }
    const actionsForPage = () => contents.querySelectorAll<HTMLButtonElement>('[data-action]')
    const craft = ['splint', 'dry', 'meal', 'wrap', 'bait', 'snare', 'fuel']
    const choices =
      section === 'Skills'
        ? view.skills
        : view.actions.filter((action) => craft.includes(action.id) === (section === 'Craft'))
    for (const { id, label, detail, disabled } of choices)
      addAction(id, label, detail, disabled, () => packAction(s, id, campOpen))
    if (section === 'Condition' && game.stage >= 2 && !s.usedWrap && game.mode === 'play')
      addAction('blanket', 'Use blanket', 'Warm up with the emergency blanket. One use.', '', () => {
        game.wrapUp()
        return game.tip
      })
    contents.append(actions)
  }
  for (const section of sections) {
    const tab = node('button', '', section)
    tab.type = 'button'
    tab.onclick = () => render(section)
    tabs.append(tab)
  }
  render('Condition')
}
