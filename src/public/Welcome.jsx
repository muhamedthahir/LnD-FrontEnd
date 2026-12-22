import React from 'react'
import { courses } from './catalog.js'

const drawings = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  python: 'm8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  java: 'M4 10h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11h2a3 3 0 0 1 0 6h-2M8 7c-3-3 3-3 0-6m5 6c-3-3 3-3 0-6M3 22h16',
  logic: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zm11 3.5 3.5-3.5 3.5 3.5-3.5 3.5z',
  talk: 'M3 4h14v11H8l-5 4zM17 8h4v13l-5-3h-5m-4-9h6',
  group: 'M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M9.5 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M17 4a4 4 0 0 1 0 7m1 3q4 1 3 6',
  study: 'm2 9 10-5 10 5-10 5zm4 3v5q6 5 12 0v-5m4-3v8',
  building: 'M4 21V4h11v17M15 10h5v11M2 21h20M8 8h3m-3 4h3m-3 4h3'
}
function Mark({ name = 'arrow' }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={drawings[name]} /></svg>
}
function NavLinks() {
  return <>
    <a href="/#courses">Courses</a>
    <a href="/#practice">How it works</a>
    <a href="/#teams">For organizations</a>
  </>
}
function Brand() {
  return <a href="/" className="zen-brand"><img src="/brand.webp" alt="" width="42" height="42" />CampusZen</a>
}
function Courses({ current }) {
  return <section id="courses" className="zen-courses">
    <div className="zen-wrap">
      <div className="zen-label">Course catalog</div>
      <h2>{current ? 'More courses to explore' : 'Explore our courses'}</h2>
      <div className="zen-grid">
        {courses.filter(item => item.slug !== current?.slug).map(item =>
          <a className="zen-card" key={item.slug} href={item.path}>
            <div className="zen-card-top"><span data-icon={item.icon}><Mark name={item.icon} /></span>{item.category}</div>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <strong>View course <Mark /></strong>
          </a>)}
      </div>
    </div>
  </section>
}
const audiences = [
  ['study','Students','Work through assigned courses, test your code and use your assessment results to decide what to practice next.'],
  ['group','Colleges','Group students by department, assign courses and track placement readiness across batches.'],
  ['building','Companies','Set up technical assessments, invite candidates and compare results for hiring or employee training.']
]

export default function Welcome({ course, onSignIn, signedIn = false }) {
  const access = signedIn ? '/dashboard' : '/login'
  const open = signedIn ? undefined : onSignIn
  return <div className="zen-public">
    <header className="zen-header"><div className="zen-wrap">
      <details className="zen-mobile-nav" onClick={event => {
        if (event.target.closest('a')) event.currentTarget.open = false
      }} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary').focus()
        }
      }}>
        <summary aria-label="Navigation"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path stroke="currentColor" strokeWidth="2" d="M3 5h18M3 12h18M3 19h18" /></svg></summary>
        <nav aria-label="Mobile navigation"><NavLinks /></nav>
      </details>
      <Brand />
      <nav aria-label="Main navigation">
        <NavLinks />
      </nav>
      <a className="zen-button" href={access} onClick={open}>{signedIn ? 'Dashboard' : 'Sign in'} <Mark /></a>
    </div></header>
    <main>
      {course ? <section className="zen-wrap zen-detail">
        <a href="/#courses">← All courses</a>
        <div className="zen-label">{course.category} · Course preview</div>
        <h1>{course.name}</h1><p>{course.description}</p>
        <h2>What you’ll practice</h2>
        {course.topics.map(([title, body]) => <article key={title}><h3>{title}</h3><p>{body}</p></article>)}
        <div className="zen-access">
          <a className="zen-button" href={signedIn ? '/courses/user-courses' : access} onClick={open}>{signedIn ? 'My courses' : 'Sign in to learn'} <Mark /></a>
          <p>Lessons are available to enrolled learners. <a href={'mailto:info@campuszen.in?subject=' + encodeURIComponent('Course enquiry – ' + course.name)}>Ask about enrollment</a></p>
        </div>
      </section> : <section className="zen-wrap zen-hero">
        <div>
          <div className="zen-label"><span />CampusZen Practice</div>
          <h1>Practice smarter.<br /><em>Get job-ready.</em></h1>
          <p>Build coding, aptitude and communication skills with hands-on courses and mock assessments for campus placements.</p>
          <div className="zen-actions">
            <a className="zen-button" href="#courses">Explore courses <Mark /></a>
            <a className="zen-secondary" href="#practice">How it works <Mark /></a>
          </div>
        </div>
        <img className="zen-art" src="/campuszen-practice.webp" width="1152" height="887" alt="Student practicing coding on a laptop" />
      </section>}
      <Courses current={course} />
      {!course && <>
        <section className="zen-wrap zen-steps" id="practice">
          <div className="zen-label">How it works</div>
          <h2>From a first lesson to a timed test</h2>
          <ol>{[
            ['Choose a course','Preview the topics here. Sign in with your CampusZen account to open the courses assigned to you.'],
            ['Practice as you learn','Solve quizzes and run code against sample inputs. Add your own test cases to check tricky scenarios.'],
            ['Review your progress','Take a timed assessment, check your results and revisit the topics that need more work.']
          ].map(([title,body],i) => <li key={title}><b>0{i+1}</b><h3>{title}</h3><p>{body}</p></li>)}</ol>
        </section>
        <section id="teams" className="zen-teams"><div className="zen-wrap">
          <div className="zen-label">Who it’s for</div>
          <h2>For learners and the teams behind them</h2>
          <div>{audiences.map(([icon,title,body]) => <article key={icon}><Mark name={icon}/><h3>{title}</h3><p>{body}</p></article>)}</div>
          <a href="mailto:info@campuszen.in?subject=CampusZen%20training%20enquiry" className="zen-button">Talk to our team <Mark /></a>
        </div></section>
      </>}
    </main>
    <footer className="zen-wrap"><Brand /><a href="https://www.campuszen.in/">CampusZen Learning Solutions ↗</a><a href="mailto:info@campuszen.in">info@campuszen.in</a></footer>
  </div>
}
