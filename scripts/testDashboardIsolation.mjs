import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionStore } from '../src/store/index.js'
import { workspaceKey } from '../src/utils/authToken.js'
import { fetchAdminDashboardStats } from '../src/store/dashboardSlice.js'
import { fetchInstitutions, fetchMasterData, fetchQuestionBanks } from '../src/store/masterDataSlice.js'

const token = fields => 'header.' + Buffer.from(JSON.stringify({
  id: 1, role: 'college_admin', college_name: 'North', ...fields
})).toString('base64url') + '.signature'

test('workspace follows account, role and college, preserving normal renewals', () => {
  const key = workspaceKey(token())
  assert.equal(workspaceKey(token({ exp: 1000 })), key)
  for (const change of [{ id: 2 }, { role: 'student' }, { college_name: 'South' }, { college_id: 3 }]) {
    assert.notEqual(workspaceKey(token(change)), key)
  }
  assert.notEqual(workspaceKey(null), key)
})

const params = { apiBaseUrl: 'https://example.test', accessToken: token() }
const response = total => Response.json({
  courseStats: { total },
  recentAdministrations: [{ id: total }],
  tags: [{ id: total }],
  institutions: [{ id: total }],
  questionBanks: [{ id: total }]
})

test('a second login starts empty and late completions stay in the previous session', async t => {
  const previous = createSessionStore()
  const pending = []
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => pending.push(resolve)))
  const thunks = [fetchAdminDashboardStats, fetchMasterData, fetchInstitutions, fetchQuestionBanks]
  const old = thunks.map(thunk => previous.dispatch(thunk(params)))
  const current = createSessionStore()
  assert.equal(current.getState().dashboard.statsLoaded, false)
  assert.equal(current.getState().masterData.isLoaded, false)
  const next = thunks.map(thunk => current.dispatch(thunk({ ...params, accessToken: token({ id: 2 }) })))
  pending.splice(4).forEach(resolve => resolve(response(2)))
  await Promise.all(next)
  pending.forEach(resolve => resolve(response(1)))
  await Promise.all(old)
  assert.equal(previous.getState().dashboard.courseStats.total, 1)
  const { dashboard, masterData } = current.getState()
  assert.equal(dashboard.courseStats.total, 2)
  assert.deepEqual(dashboard.administrations, [{ id: 2 }])
  for (const field of ['tags', 'institutions', 'questionBanks']) {
    assert.deepEqual(masterData[field], [{ id: 2 }])
  }
})

test('latest dashboard refresh wins and a failed refresh retains previous values with an error', async t => {
  const store = createSessionStore()
  let finish
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { finish = resolve }))
  const older = store.dispatch(fetchAdminDashboardStats(params))
  const finishOlder = finish
  const newer = store.dispatch(fetchAdminDashboardStats(params))
  finish(response(2))
  await newer
  finishOlder(response(1))
  await older
  const failed = store.dispatch(fetchAdminDashboardStats(params))
  finish(new Response(null, { status: 500 }))
  await failed
  const { dashboard } = store.getState()
  assert.equal(dashboard.courseStats.total, 2)
  assert.equal(dashboard.statsLoaded, true)
  assert.ok(dashboard.statsError)
})
