import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useApi } from '../../../contexts/ApiContext';
import { authenticatedFetch } from '../../../utils/api';
import { fetchAdminDashboardStats, selectCoursesLoading, selectCourseStats, selectAdministrations, selectAdministrationsLoading, selectAdminStats } from '../../../store/dashboardSlice';
import { ActionButton, EmptyState, LoadingState, Metric, PageContent, Panel } from '../../../design/Primitives';
import CourseCard from '../../../design/CourseCard';
import Icon from '../../../design/Icon';
import './Overview.css';
function Composition({
  stats
}) {
  const items = [{
    label: 'Published',
    value: stats.published,
    color: 'var(--success)'
  }, {
    label: 'Draft',
    value: stats.draft,
    color: 'var(--warning)'
  }, {
    label: 'In progress',
    value: stats.inProgress || 0,
    color: 'var(--accent-primary)'
  }];
  return <><div className="overview-chart" role="img" aria-label={items.map(item => item.label + ': ' + item.value).join(', ')}>{items.filter(item => item.value > 0).map(item => <span key={item.label} style={{
        width: item.value / Math.max(1, stats.total) * 100 + '%',
        background: item.color
      }} />)}</div><div className="overview-legend">{items.map(item => <span key={item.label}><i style={{
          background: item.color
        }} />{item.label} <strong>{item.value}</strong></span>)}</div></>;
}
export default function Dashboard() {
  const {
    user
  } = useOutletContext();
  const {
    apiBaseUrl,
    accessToken
  } = useApi();
  const dispatch = useDispatch();
  const stats = useSelector(selectCourseStats);
  const adminStats = useSelector(selectAdminStats);
  const recent = useSelector(selectAdministrations);
  const busy = useSelector(selectCoursesLoading);
  const deliveryBusy = useSelector(selectAdministrationsLoading);
  const { statsLoaded, statsError } = useSelector(state => state.dashboard);
  const [profile, setProfile] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [learning, setLearning] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const admin = ['primary_admin', 'campuszen_admin', 'college_admin'].includes(user?.role);
  useEffect(() => {
    if (!apiBaseUrl || !user) return;
    if (admin) {
      const request = dispatch(fetchAdminDashboardStats({ apiBaseUrl, accessToken }));
      return () => request.abort();
    }
    const controller = new AbortController();
    const loadProfile = () => authenticatedFetch('/api/user-details/completion', {
      signal: controller.signal
    }, apiBaseUrl, accessToken).then(async response => {
      if (response.ok) setProfile(await response.json());
    }).catch(() => {});
    loadProfile();
    window.addEventListener('profileUpdated', loadProfile);
    setLoading(true);
    setError('');
    Promise.all(['/api/courses/my-courses', '/api/assessment/my-assessments'].map(url => authenticatedFetch(url, {
      signal: controller.signal
    }, apiBaseUrl, accessToken).then(async response => {
      if (!response.ok) throw Error('Unable to load your learning overview.');
      return response.json();
    }))).then(([courses, tests]) => {
      if (controller.signal.aborted) return;
      const unique = new Map();
      for (const item of Array.isArray(courses) ? courses : courses.courses || []) {
        const id = item.course_id || item.id;
        if (!unique.has(id)) unique.set(id, {
          ...item,
          id,
          name: item.course_name || item.name,
          thumbnail: item.thumbnail || item.course_thumbnail,
          short_description: item.course_description || item.short_description,
          enrollment_status: item.status
        });
      }
      setLearning([...unique.values()]);
      setAssessments(Array.isArray(tests) ? tests : tests.assessments || []);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
      window.removeEventListener('profileUpdated', loadProfile);
    };
  }, [apiBaseUrl, accessToken, user, admin, dispatch, retry]);
  const upcoming = assessments.filter(item => !['COMPLETED','SUBMITTED','DISQUALIFIED'].includes(item.status));
  const availableCourses = learning.filter(course => ![course.enrollment_status, course.user_course_status, course.course_status].some(status => String(status).toLowerCase() === 'expired') && (Number(course.progress_percentage) || 0) < 100 && course.status !== 'completed');
  const nextCourse = availableCourses.find(course => Number(course.progress_percentage) > 0) || availableCourses[0];
  const nextProgress = Number(nextCourse?.progress_percentage) || 0;
  if (!user) return <LoadingState />;
  return <PageContent view="Dashboard" backAction={<ActionButton variant="secondary" onClick={() => admin ? dispatch(fetchAdminDashboardStats({
        apiBaseUrl,
        accessToken
      })) : setRetry(value => value + 1)} loading={admin ? busy : loading}><Icon name="refresh" />{admin ? busy ? 'Refreshing…' : 'Refresh' : loading ? 'Refreshing…' : 'Refresh'}</ActionButton>}>
    <span className="overview-refresh-status" role="status">{(admin ? busy : loading) ? 'Refreshing dashboard' : admin ? statsLoaded && !statsError ? 'Dashboard is up to date' : '' : !error ? 'Dashboard is up to date' : ''}</span>
    {!admin && profile && !profile.isComplete && !dismissed && <div className="cz-notice overview-profile"><div><strong>Your profile is {profile.completionPercentage ?? profile.percentage ?? 0}% complete</strong><p>Add your missing details.</p></div><Link className="cz-button" to="/personal-details">Complete profile<Icon name="arrow" /></Link><ActionButton variant="quiet" aria-label="Dismiss profile reminder" onClick={() => setDismissed(true)}><Icon name="close" /></ActionButton></div>}
    {admin && statsError && <Panel><p role="alert">{statsLoaded ? 'Refresh failed. Showing the last available overview.' : 'Unable to load your overview.'} Use Refresh to try again.</p></Panel>}
    {admin ? !statsLoaded ? (statsError ? null : <LoadingState />) : <><div className="overview-metrics"><Metric label="Total courses" value={stats.total} tone="accent" /><Metric label="Published courses" value={stats.published} /><Metric label="Course deliveries" value={adminStats.total} /><Metric label="Draft courses" value={stats.draft} /></div><div className="overview-main"><Panel><div className="overview-section-title"><div><span className="cz-eyebrow">Delivery activity</span><h2>Recent course deliveries</h2></div><Link to="/admin/courses/administrations">View all<Icon name="arrow" /></Link></div>{deliveryBusy && !recent.length ? <LoadingState /> : recent.length ? recent.slice(0, 5).map(item => <Link key={item.id} className="overview-row overview-delivery" to={'/admin/courses/administrations/' + item.id}><div><strong>{item.administration_name}</strong><small>{item.course_name} · {item.total_invites || 0} {Number(item.total_invites) === 1 ? 'participant' : 'participants'}</small></div><span className="overview-status" data-status={item.status?.toLowerCase()}>{item.status?.toLowerCase()}</span><Icon name="chevron" /></Link>) : <EmptyState><h3>Your next delivery starts here</h3><p>Create an administration to invite a group of learners.</p></EmptyState>}</Panel><Panel><div className="overview-section-title"><h2>Quick actions</h2></div><div className="overview-quick-links">{[{
              title: 'Create a group',
              note: 'Choose students by department',
              path: '/admin/groups/create',
              icon: 'users'
            }, {
              title: 'Create a delivery',
              note: 'Assign a course to learners',
              path: '/admin/courses/administrations/create',
              icon: 'book'
            }, {
              title: 'Create an assessment',
              note: 'Set up a new test',
              path: '/admin/assessments/create',
              icon: 'check'
            }].map(item => <Link key={item.path} to={item.path}><Icon name={item.icon} /><div><strong>{item.title}</strong><small>{item.note}</small></div><Icon name="arrow" /></Link>)}</div></Panel></div><div className="overview-main"><Panel><span className="cz-eyebrow">Content health</span><h2>Course library</h2><Composition stats={stats} /></Panel><Panel><span className="cz-eyebrow">Delivery health</span><h2>Course administrations</h2><Composition stats={adminStats} /></Panel></div></> : loading ? <LoadingState /> : error ? <Panel><p role="alert">{error}</p><ActionButton variant="secondary" onClick={() => setRetry(value => value + 1)}>Try again</ActionButton></Panel> : <>
      {nextCourse && <Panel className="overview-next" aria-labelledby="overview-next-course">
        <div className="overview-next-icon"><Icon name="book" /></div>
        <div className="overview-next-copy">
          <span className="cz-eyebrow">{nextProgress > 0 ? 'Continue learning' : 'Start learning'}</span>
          <h2 id="overview-next-course">{nextCourse.name}</h2>
          <div className="overview-next-progress"><progress aria-label="Course progress" value={nextProgress} max={100} /><span>{nextProgress}% complete</span></div>
        </div>
        <Link className="cz-button cz-button--primary" to={'/courses/' + nextCourse.id}>{nextProgress > 0 ? 'Continue course' : 'Explore course'}<Icon name="arrow" /></Link>
      </Panel>}
      <div className="overview-metrics"><Metric label="My courses" value={learning.length} tone="accent" /><Metric label="In progress" value={learning.filter(item => item.progress_percentage > 0 && item.progress_percentage < 100).length} /><Metric label="Completed courses" value={learning.filter(item => item.progress_percentage === 100 || item.status === 'completed').length} /><Metric label="My assessments" value={assessments.length} /></div><Panel><div className="overview-section-title"><h2>Your courses</h2><Link to="/courses/user-courses">All courses<Icon name="arrow" /></Link></div>{learning.length ? <div className="overview-courses">{learning.slice(0, 3).map(course => <CourseCard key={course.id} course={course} showProgress />)}</div> : <EmptyState><h3>Your learning journey starts here</h3><p>Courses assigned by your institution will appear here.</p></EmptyState>}</Panel><Panel><div className="overview-section-title"><h2>Upcoming assessments</h2><Link to="/assessments">View all assessments<Icon name="arrow" /></Link></div>{upcoming.length ? upcoming.slice(0, 3).map(item => <Link key={item.user_mapping_id || item.id} className="overview-row" to={'/user/assessments/' + (item.user_mapping_id || item.id) + '/start'}><div><strong>{item.assessment_title || item.title || item.display_name}</strong><small>{Math.ceil((item.total_duration || item.total_time || 0) / 60)} minutes · {String(item.status || 'Available').replaceAll('_', ' ')}</small></div><Icon name="arrow" /></Link>) : <p>No assessments assigned yet. Check back when your next one is ready.</p>}</Panel></>}
  </PageContent>;
}
