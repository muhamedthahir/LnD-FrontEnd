import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as XLSX from 'xlsx';
import { buildStudentBatches } from '../src/pages/admin/Users/bulkUploadBatches.js';

const source = readFileSync(new URL('../src/features/admin/Users/Users.jsx', import.meta.url), 'utf8');
function handlers(start, end, state) {
  const context = vm.createContext({
    apiBaseUrl: 'https://example.invalid', accessToken: 'token',
    API_ENDPOINTS: { USERS: { LIST: '/users', DELETE: id => '/users/' + id } },
    SUCCESS_MESSAGES: {}, ERROR_MESSAGES: {}, toast: { success() {}, error() {} },
    ...state
  });
  for (const key of Object.keys(state)) {
    context['set' + key[0].toUpperCase() + key.slice(1)] = value => { context[key] = value; };
  }
  const code = source.slice(source.indexOf('const ' + start + ' ='), source.indexOf('const ' + end + ' ='));
  vm.runInContext(code.replace("await import('xlsx')", 'xlsx'), context);
  return expression => vm.runInContext(expression, context);
}

test('cancel sends no request, confirm lets the API check admins on other pages and reports rejection', async () => {
  const admins = [1, 2].map(id => ({ id, role: 'college_admin', college_name: 'A' }));
  const requests = [];
  const run = handlers('handleDeleteClick', 'handleDownloadTemplate', {
    users: admins.slice(0, 1), selectedUser: null, showDeleteModal: false, deleteError: null,
    userToDelete: null, fetchUsers() {},
    async fetch(url, init) {
      requests.push([url, init.method]);
      if (admins.length === 1) return Response.json({ error: 'Last admin' }, { status: 400 });
      admins.shift();
      return new Response();
    }
  });
  run('handleDeleteClick(1)');
  assert.equal(run('showDeleteModal'), true);
  run('handleDeleteCancel()');
  assert.equal(run('showDeleteModal'), false);
  assert.equal(requests.length, 0);
  await run('handleDeleteClick(1); handleDeleteConfirm()');
  assert.deepEqual(requests, [['https://example.invalid/users/1', 'DELETE']]);
  assert.equal(run('showDeleteModal'), false);
  await run('users = [{id:2, role:"college_admin", college_name:"A"}]; handleDeleteClick(2); handleDeleteConfirm()');
  assert.equal(run('deleteError'), 'Last admin');
  assert.equal(run('showDeleteModal'), true);
});

test('failed college change clears rows and pagination until a successful retry', async () => {
  let fail = true;
  const run = handlers('fetchUsers', 'onUploadCompleted', {
    URL, AbortController, useCallback: fn => fn, usersRequestRef: { current: null },
    users: [{ id: 1 }], totalCount: 21, loading: false, loadFailed: false,
    selectedCollege: 'B', currentPage: 1, pageSize: 10, debouncedSearch: '',
    async fetch(url) {
      assert.equal(url.searchParams.get('college'), 'B');
      return fail ? new Response(null, { status: 503 }) : Response.json({ users: [{ id: 2 }], total: 1 });
    }
  });
  await run('fetchUsers()');
  assert.equal(run('users.length'), 0);
  assert.equal(run('totalCount'), 0);
  assert.equal(run('loadFailed && !loading'), true);
  fail = false;
  await run('fetchUsers()');
  assert.equal(run('users[0].id'), 2);
  assert.equal(run('loadFailed'), false);
});

test('a student after blank rows beyond 5,002 prevents partial submission', async () => {
  const sheet = XLSX.utils.aoa_to_sheet([['Name'], ['First']]);
  XLSX.utils.sheet_add_aoa(sheet, [['Last']], { origin: 'A5003' });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Students');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  let requests = 0;
  const run = handlers('handleBulkUpload', 'filterCollegeOptions', {
    xlsx: XLSX, buildStudentBatches, bulkUploadLoading: false, uploadJob: {}, bulkUploadResult: null,
    bulkUploadData: { college_name: 'A', file: { size: bytes.byteLength, arrayBuffer: async () => bytes } },
    fetch() { requests++; }
  });
  await run('handleBulkUpload({preventDefault(){}})');
  assert.match(run('bulkUploadResult.error'), /beyond row 5,002/);
  assert.equal(requests, 0);
});
