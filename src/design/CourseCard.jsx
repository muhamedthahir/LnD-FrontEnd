import { Link, useOutletContext } from 'react-router-dom'
import Icon from './Icon'
export default function CourseCard({ course, showProgress = false, onDelete }) {
  const { user } = useOutletContext() || {}
  const isAdmin = ['primary_admin','campuszen_admin','college_admin'].includes(user?.role)
  const expired = !isAdmin && [course.enrollment_status,course.user_course_status,course.course_status].some(value => String(value).toLowerCase() === 'expired')
  const progress = Math.max(0,Math.min(100,Number(course.progress_percentage) || 0))
  const subject = String(course.category || '').toLowerCase()
  const symbol = subject.includes('program') ? 'code' : subject.includes('aptitude') ? 'layers' : subject.includes('soft') ? 'users' : 'book'
  const href = isAdmin ? `/admin/courses/management/${course.id}/edit` : `/courses/${course.id}`
  return <article className={`cz-course-card ${expired ? 'is-expired' : ''}`}>
    <div className="cz-course-cover" data-symbol={course.thumbnail ? undefined : symbol}>{course.thumbnail ? <img src={course.thumbnail} alt="" loading="lazy"/> : <Icon name={symbol}/>}<span>{course.competency_level || 'Learning path'}</span></div>
    <div className="cz-course-content"><span className="cz-eyebrow">{course.category || 'Course'}</span><h3>{course.name}</h3>{showProgress ? <div className="cz-course-progress"><progress aria-label={`${course.name} progress`} value={progress} max={100}/><span>{progress}% complete</span></div> : <span className="cz-course-status">{course.status === 'published' ? 'Published' : 'Draft'}</span>}
      {expired ? <span className="cz-course-expired">Access expired</span> : isAdmin && onDelete ? <div className="cz-course-actions"><Link className="cz-course-action" to={href}>Manage course<Icon name="arrow"/></Link><button type="button" className="cz-button cz-button--danger" onClick={() => onDelete(course)}>Delete</button></div> : <Link className="cz-course-action" to={href}>{isAdmin ? 'Manage course' : progress === 100 ? 'Review course' : progress > 0 ? 'Continue learning' : 'Explore course'}<Icon name="arrow"/></Link>}</div>
  </article>
}
