// Publication allowlist. Never derive public copy from private course or assessment records.
export const origin = 'https://practice.campuszen.in'
export const home = {
  title: 'CampusZen Practice | Coding, Aptitude & Placement Preparation',
  description: 'Prepare for campus placements with CampusZen. Explore Python and Java coding practice, aptitude tests, communication skills and assessments for students and teams.',
  path: '/'
}

export const courses = [
  {
    slug: 'python-dsa', name: 'Python & DSA', category: 'Coding', icon: 'python',
    description: 'Learn Python fundamentals, then use lists, stacks and dictionaries to solve coding interview problems.',
    topics: [
      ['Python fundamentals', 'Break a problem into functions and use loops and conditions to handle different inputs.'],
      ['Data structures', 'Compare a list with a dictionary for tasks like counting repeated words or finding a missing value.'],
      ['Interview practice', 'Trace a search or sort, test edge cases and explain how much time and memory your solution needs.']
    ]
  },
  {
    slug: 'java-dsa', name: 'Java & DSA', category: 'Coding', icon: 'java',
    description: 'Build a foundation in Java, object-oriented programming and data structures for technical interviews.',
    topics: [
      ['Core Java', 'Work with strings, arrays and methods, and learn to read compiler feedback.'],
      ['Object-oriented design', 'Use classes and interfaces to model a small application and keep responsibilities separate.'],
      ['Algorithms in Java', 'Choose collections for a problem, compare alternative approaches and explain your solution in an interview.']
    ]
  },
  {
    slug: 'aptitude', name: 'Aptitude Training', category: 'Aptitude', icon: 'logic',
    description: 'Improve speed and accuracy in quantitative aptitude, logical reasoning and verbal ability tests.',
    topics: [
      ['Quantitative aptitude', 'Practice ratios, percentages and time-and-work problems with an eye on calculation speed.'],
      ['Logical reasoning', 'Turn clues into diagrams and tables to solve patterns, sequences and arrangements.'],
      ['Verbal ability', 'Find the main idea in a passage and use context to narrow your choices under time pressure.']
    ]
  },
  {
    slug: 'soft-skills', name: 'Soft Skills', category: 'Communication', icon: 'talk',
    description: 'Practice interview answers, group discussions and workplace communication with a focus on teamwork.',
    topics: [
      ['Interview preparation', 'Prepare a concise introduction and describe a project through the problem, your contribution and the outcome.'],
      ['Group discussions', 'Build on another speaker’s idea, disagree constructively and summarize a discussion.'],
      ['Professional attitude', 'Practice responding to feedback, asking for help and taking ownership of a team task.']
    ]
  }
].map(course => ({ ...course, path: '/learn/' + course.slug + '.html', title: course.name + ' for Campus Placements | CampusZen Practice' }))

export const publicPages = [home, ...courses]
