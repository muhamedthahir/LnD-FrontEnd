import { useState } from 'react';
import { ActionButton, Panel } from '../design/Primitives';
import Pagination from './Pagination/Pagination';
import './roster.css';

const departmentOf = student => student.department?.trim() || '';

export default function StudentRoster({ students, members, onChange, department, name, college, busy }) {
  const departments = [...new Set(students.map(departmentOf).filter(Boolean))].sort();
  const [filter, setFilter] = useState(departments.includes(department) ? department : '');
  const [query, setQuery] = useState('');
  const [previousView, setPreviousView] = useState(null);
  const membersOnly = previousView !== null;
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  function toggleReview() {
    setPreviousView(membersOnly ? null : { filter, query, page, size });
    setFilter(previousView?.filter ?? '');
    setQuery(previousView?.query ?? '');
    setPage(previousView?.page ?? 1);
    setSize(previousView?.size ?? size);
  }
  const selected = new Set(members.map(student => student.id));
  const search = query.trim().toLowerCase();
  const matches = students.filter(student =>
    (!membersOnly || selected.has(student.id)) &&
    (!filter || departmentOf(student) === filter) &&
    [student.name, student.email, student.roll_number].some(value => String(value ?? '').toLowerCase().includes(search)));
  const current = Math.min(page, Math.ceil(matches.length / size) || 1);
  const all = matches.length > 0 && matches.every(student => selected.has(student.id));
  function toggle(rows, checked) {
    const next = new Set(selected);
    rows.forEach(student => checked ? next.add(student.id) : next.delete(student.id));
    onChange(students.filter(student => next.has(student.id)));
  }
  return <Panel className="form-section roster">
    <div className="roster-bar"><h2>{name} · {college}</h2>
      <strong aria-live="polite">{members.length} selected</strong></div>
    <div className="roster-tools">
      <input type="search" aria-label="Search students" placeholder="Name, email or roll number" value={query}
        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
        onChange={e => { setQuery(e.target.value); setPage(1); }} />
      <select aria-label="Filter by profile department" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}>
        <option value="">All departments</option>
        {departments.map(item => <option key={item}>{item}</option>)}
      </select>
      <ActionButton type="button" variant="secondary" aria-pressed={membersOnly}
        onClick={toggleReview}>
        {membersOnly ? 'Show all students' : 'Review selected'}
      </ActionButton>
    </div>
    <div className="roster-bar"><span>{matches.length} matching students</span>
      <ActionButton type="button" variant="quiet" disabled={busy || !matches.length}
        onClick={() => toggle(matches, !all)}>{all ? 'Remove' : 'Select'} all {matches.length} matches</ActionButton>
    </div>
    {matches.slice((current - 1) * size, current * size).map(student =>
      <label key={student.id} className="roster-person">
        <input type="checkbox" checked={selected.has(student.id)} disabled={busy}
          onChange={e => toggle([student], e.target.checked)} />
        <span><strong>{student.name}</strong><small>{[student.roll_number, student.email].filter(Boolean).join(' · ')}</small></span>
        <span>{departmentOf(student) || 'No department'}</span>
      </label>)}
    {!matches.length && <p>{membersOnly && !members.length ? 'No students selected yet.' : 'No matching students.'}</p>}
    {matches.length > 5 && <Pagination currentPage={current} pageSize={size} totalCount={matches.length} itemName="students"
      onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(1); }} pageSizeOptions={[5, 10, 20, 50]} />}
  </Panel>;
}
