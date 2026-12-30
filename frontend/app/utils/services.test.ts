import assert from 'node:assert/strict'
import { test } from 'node:test'
import { landingSections, workspaceServices } from './services.ts'

const page = (path: string, category: string, label: string, target = 'https://tool.example/') => ({
  path,
  meta: {
    workspaceCategory: category,
    workspaceLabel: label,
    workspaceDescription: `${label} 설명`,
    workspaceIcon: 'package',
    workspaceTarget: target
  }
})

const names = (sections: ReturnType<typeof landingSections>) =>
  sections.map(({ title, services }) => [title, services.map(service => service.label)])

test('today: the two built-in services, in one section', () => {
  assert.deepEqual(names(landingSections([])), [['계측', ['E-Beam Metrology', 'AFM Metrology']]])
})

test('a registered service joins the section its category names, after the built-in ones', () => {
  const routes = [
    page('/file-manager', '운영 도구', 'File Manager'),
    page('/foup-manager', '운영 도구', 'Foup Manager'),
    page('/thickness', '계측', 'Thickness Metrology')
  ]
  assert.deepEqual(names(landingSections(workspaceServices(routes))), [
    ['계측', ['E-Beam Metrology', 'AFM Metrology', 'Thickness Metrology']],
    ['운영 도구', ['File Manager', 'Foup Manager']]
  ])
})

test('a category of its own becomes a section after the known ones', () => {
  const routes = [page('/a', '공정 분석', 'A'), page('/b', '운영 도구', 'B'), page('/c', '공정 분석', 'C')]
  assert.deepEqual(names(landingSections(workspaceServices(routes))).slice(1), [
    ['운영 도구', ['B']],
    ['공정 분석', ['A', 'C']]
  ])
})

test('a card says what it is, where it goes and whether that is another server', () => {
  const [linked, bundled] = workspaceServices([
    page('/foup-manager', '운영 도구', 'Foup Manager'),
    page('/file-manager', '운영 도구', 'File Manager', '/ws/file_manager/index.html')
  ])
  assert.deepEqual(linked, {
    id: '/foup-manager',
    section: '운영 도구',
    label: 'Foup Manager',
    description: 'Foup Manager 설명',
    icon: 'package',
    to: '/foup-manager',
    external: true
  })
  assert.equal(bundled?.external, false)
})

test('ordinary pages are not services', () => {
  assert.deepEqual(workspaceServices([{ path: '/chat', meta: {} }]), [])
})

test('AFM leaves with its switch', () => {
  assert.deepEqual(names(landingSections([], { afm: false })), [['계측', ['E-Beam Metrology']]])
})
